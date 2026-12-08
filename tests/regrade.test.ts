import { describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { regradeIsian } from '../src/domain/regrade';
import { parseBreakdown } from '../src/domain/scoring';
import { addQuestion, addUser, makeTestDb } from './helpers/testDb';

/**
 * A finished attempt graded by the older, stricter matcher: "perihal surat"
 * scored 0 although the key is "perihal". One pg item, answered right, must
 * not change.
 */
function seedOldAttempt(sqlite: Database.Database) {
  const student = addUser(sqlite, 'Dina');
  addQuestion(sqlite, { id: 'pg-1', subject: 'matematika' });
  const body = { kind: 'isian', input: 'text' };
  const key = { kind: 'isian', spec: { mode: 'text', accepted: ['perihal', 'hal'] } };
  sqlite
    .prepare(
      `INSERT INTO questions
         (id, exam_id, subject, content_domain, competency, difficulty, type, stem_md,
          options_json, answer_json, explanation_md, fingerprint, batch, aktif)
       VALUES ('isian-1', 'tka-sd', 'bahasa_indonesia', 'informasi', 'penalaran', 'mudah', 'isian',
               'Bagian surat resmi yang berisi pokok surat secara singkat disebut ....',
               ?, ?, 'Pembahasan', 'isian-1', 'uji', 1)`,
    )
    .run(JSON.stringify(body), JSON.stringify(key));

  const assignment = Number(
    sqlite.prepare("INSERT INTO assignments (judul) VALUES ('Latihan surat')").run().lastInsertRowid,
  );
  const snapshot = {
    'isian-1': { type: 'isian', body, answer: key },
    'pg-1': {
      type: 'pg',
      body: { kind: 'choices', choices: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] },
      answer: { kind: 'single', correct: 'a' },
    },
  };
  const attempt = Number(
    sqlite
      .prepare(
        `INSERT INTO attempts (assignment_id, user_id, status, question_order_json, option_orders_json,
                               item_snapshot_json, score_points, score_max, score_percent)
         VALUES (?, ?, 'selesai', ?, '{}', ?, 1, 2, 50)`,
      )
      .run(assignment, student, JSON.stringify(['isian-1', 'pg-1']), JSON.stringify(snapshot)).lastInsertRowid,
  );
  const answer = sqlite.prepare(
    `INSERT INTO attempt_answers (attempt_id, question_id, response_json, is_correct, points, points_max)
     VALUES (?, ?, ?, ?, ?, 1)`,
  );
  answer.run(attempt, 'isian-1', JSON.stringify({ kind: 'isian', text: 'perihal surat' }), 0, 0);
  answer.run(attempt, 'pg-1', JSON.stringify({ kind: 'single', choice: 'a' }), 1, 1);
  return attempt;
}

const score = (sqlite: Database.Database, id: number) =>
  sqlite
    .prepare('SELECT score_points AS points, score_percent AS percent, score_breakdown_json AS b FROM attempts WHERE id = ?')
    .get(id) as { points: number; percent: number; b: string | null };

describe('re-marking short answers', () => {
  it('shows the change first and writes nothing', () => {
    const sqlite = makeTestDb();
    const attempt = seedOldAttempt(sqlite);

    const report = regradeIsian(sqlite, { apply: false });
    expect(report.attemptsChecked).toBe(1);
    expect(report.changed).toEqual([
      {
        attemptId: attempt,
        student: 'Dina',
        assignment: 'Latihan surat',
        oldPercent: 50,
        newPercent: 100,
        items: [{ questionId: 'isian-1', typed: 'perihal surat', oldPoints: 0, newPoints: 1 }],
      },
    ]);
    expect(score(sqlite, attempt).percent).toBe(50);
  });

  it('applies the new mark, the attempt score and its breakdown', () => {
    const sqlite = makeTestDb();
    const attempt = seedOldAttempt(sqlite);

    regradeIsian(sqlite, { apply: true });
    const row = sqlite
      .prepare("SELECT points, is_correct AS ok FROM attempt_answers WHERE attempt_id = ? AND question_id = 'isian-1'")
      .get(attempt) as { points: number; ok: number };
    expect(row).toEqual({ points: 1, ok: 1 });
    const after = score(sqlite, attempt);
    expect(after.points).toBe(2);
    expect(after.percent).toBe(100);
    expect(parseBreakdown(after.b).bySubject.map((s) => s.key).sort()).toEqual(['bahasa_indonesia', 'matematika']);

    // The pg item is untouched, and a second run finds nothing left to do.
    const pg = sqlite
      .prepare("SELECT points FROM attempt_answers WHERE attempt_id = ? AND question_id = 'pg-1'")
      .get(attempt) as { points: number };
    expect(pg.points).toBe(1);
    expect(regradeIsian(sqlite, { apply: true }).changed).toEqual([]);
  });

  it('can be limited to chosen attempts and skips unfinished ones', () => {
    const sqlite = makeTestDb();
    const attempt = seedOldAttempt(sqlite);
    expect(regradeIsian(sqlite, { apply: false, attemptIds: [attempt + 1] }).attemptsChecked).toBe(0);
    sqlite.prepare("UPDATE attempts SET status = 'berjalan' WHERE id = ?").run(attempt);
    expect(regradeIsian(sqlite, { apply: false }).attemptsChecked).toBe(0);
  });
});
