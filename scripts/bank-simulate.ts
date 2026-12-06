import Database from 'better-sqlite3';
import { openSqlite } from '../src/db/client';
import { resolveDbPath } from '../src/db/path';
import { countAvailable, drawForUser } from '../src/domain/draw';
import { humanizeDuration } from '../src/domain/timing';
import { examSeconds, getExam, listExams } from '../src/domain/exam';

/**
 * Answers the question that always comes up: how many more full papers of an
 * exam can a student sit before running out of unseen questions?
 *
 *   npm run bank:simulate                    # the first active exam
 *   npm run bank:simulate -- --ujian tka-sd
 *
 * The simulation runs against an in-memory copy of the database, so real
 * student history is never touched.
 */

function salinKeMemori(sumber: string): Database.Database {
  const asal = openSqlite(sumber);
  const memori = new Database(':memory:');

  // Only some tables are copied (students, exams, questions, history), so
  // references to others such as attempts are deliberately left dangling. This
  // is a throwaway copy used for arithmetic, so foreign key checks are off.
  memori.pragma('foreign_keys = OFF');

  // SQLite's built-in tables such as sqlite_sequence cannot be recreated.
  const skema = asal
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as { sql: string | null }[];
  memori.exec(skema.map((r) => r.sql).filter((sql): sql is string => Boolean(sql)).join(';\n'));

  for (const tabel of ['users', 'exams', 'questions', 'user_question_history']) {
    const baris = asal.prepare(`SELECT * FROM ${tabel}`).all() as Record<string, unknown>[];
    if (baris.length === 0) continue;
    const kolom = Object.keys(baris[0]);
    const stmt = memori.prepare(
      `INSERT INTO ${tabel} (${kolom.join(',')}) VALUES (${kolom.map(() => '?').join(',')})`,
    );
    const masukkan = memori.transaction(() => {
      for (const row of baris) stmt.run(...kolom.map((k) => row[k]));
    });
    masukkan();
  }

  asal.close();
  return memori;
}

function main() {
  const dbPath = resolveDbPath();
  const db = salinKeMemori(dbPath);

  const flag = process.argv.indexOf('--ujian');
  const exam =
    flag >= 0 ? getExam(db, process.argv[flag + 1] ?? '') : (listExams(db, { activeOnly: true })[0] ?? null);
  if (!exam) {
    console.error('Exam not found. Run "npm run bank:sync" first, or check the --ujian id.');
    process.exit(1);
  }

  const paper = exam.subjects.map((s) => ({ examId: exam.id, subject: s.key, count: s.itemsInRealExam }));
  const totalSoal = paper.reduce((sum, p) => sum + p.count, 0);
  const perPaper = examSeconds(
    exam,
    paper.map((p) => ({ subject: p.subject, jumlahSoal: p.count })),
  );
  console.log(
    `Simulating a full ${exam.nama} paper: ${totalSoal} questions (${exam.subjects.map((s) => `${s.label} ${s.itemsInRealExam}`).join(' + ')})`,
  );
  console.log(`Proportional time per paper: ${humanizeDuration(perPaper)}\n`);

  const users = db.prepare('SELECT id, nama FROM users WHERE aktif = 1 ORDER BY nama').all() as {
    id: number;
    nama: string;
  }[];

  if (users.length === 0) {
    console.log('No active students yet.');
    db.close();
    return;
  }

  const catat = db.prepare(
    `INSERT INTO user_question_history (user_id, question_id, attempt_id, seen_at)
     VALUES (?, ?, NULL, unixepoch()) ON CONFLICT(user_id, question_id) DO NOTHING`,
  );
  const stock = (userId: number) =>
    exam.subjects.map((s) => `${s.label} ${countAvailable(db, userId, exam.id, s.key)}`).join(', ');

  for (const u of users) {
    const stokAwal = stock(u.id);
    let paket = 0;

    // Keep drawing until unseen stock no longer covers a full paper.
    for (;;) {
      let drawn: string[];
      try {
        drawn = drawForUser(db, u.id, paper, false);
      } catch {
        break;
      }
      for (const id of drawn) catat.run(u.id, id);
      paket += 1;
      if (paket > 50) break;
    }

    console.log(
      `${u.nama.padEnd(18)} can sit ${paket} more full paper(s)` +
        `\n${' '.repeat(18)}${'unseen now'.padEnd(22)}: ${stokAwal}` +
        `\n${' '.repeat(18)}${`left after ${paket}`.padEnd(22)}: ${stock(u.id)}\n`,
    );
  }

  console.log('Ran against an in-memory copy; real student history is unchanged.');
  db.close();
}

main();
