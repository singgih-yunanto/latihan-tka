import type { Database } from 'better-sqlite3';
import { parseScoringRules, type Subject } from './exam';
import { effectiveItem, parseIdList, parseResponse, parseSnapshots } from './question';
import { scoreAttempt, scoreItem, type ScoredItem } from './scoring';

/**
 * Re-mark the short typed answers (isian) of finished attempts with the
 * current matching rules, after a fix to those rules.
 *
 * Scores are normally final once given. This is the deliberate exception, for
 * correcting the grader itself: only isian items are re-marked, each with the
 * key frozen in the attempt's snapshot and the scoring rules frozen on its
 * assignment, exactly as grading does. Every other item keeps its stored
 * points. Archived earlier sittings (attempt_runs) are left as they were.
 *
 * With `apply: false` nothing is written, so the caller can show the changes
 * first.
 */

export type RegradedItem = {
  questionId: string;
  typed: string;
  oldPoints: number;
  newPoints: number;
};

export type RegradedAttempt = {
  attemptId: number;
  student: string;
  assignment: string;
  oldPercent: number;
  newPercent: number;
  items: RegradedItem[];
};

export type RegradeReport = { attemptsChecked: number; changed: RegradedAttempt[] };

type AttemptRow = {
  id: number;
  student: string;
  judul: string;
  scoringJson: string | null;
  orderJson: string;
  snapshotJson: string | null;
  percent: number | null;
};

type QuestionRow = {
  id: string;
  subject: string;
  contentDomain: string;
  competency: string;
  type: string;
  optionsJson: string;
  answerJson: string;
  stemMd: string;
};

type AnswerRow = {
  questionId: string;
  responseJson: string;
  points: number | null;
  pointsMax: number | null;
  isCorrect: number | null;
};

const EPSILON = 1e-9;

export function regradeIsian(
  sqlite: Database,
  options: { apply: boolean; attemptIds?: readonly number[] } = { apply: false },
): RegradeReport {
  const only = options.attemptIds?.length ? options.attemptIds : null;
  const attempts = sqlite
    .prepare(
      `SELECT a.id, u.nama AS student, s.judul, s.scoring_json AS scoringJson,
              a.question_order_json AS orderJson, a.item_snapshot_json AS snapshotJson,
              a.score_percent AS percent
         FROM attempts a
         JOIN users u ON u.id = a.user_id
         JOIN assignments s ON s.id = a.assignment_id
        WHERE a.status = 'selesai'
          ${only ? `AND a.id IN (${only.map(() => '?').join(',')})` : ''}
        ORDER BY a.id`,
    )
    .all(...(only ?? [])) as AttemptRow[];

  const getQuestion = sqlite.prepare(
    `SELECT id, subject, content_domain AS contentDomain, competency, type,
            options_json AS optionsJson, answer_json AS answerJson, stem_md AS stemMd
       FROM questions WHERE id = ?`,
  );
  const getAnswers = sqlite.prepare(
    `SELECT question_id AS questionId, response_json AS responseJson, points,
            points_max AS pointsMax, is_correct AS isCorrect
       FROM attempt_answers WHERE attempt_id = ?`,
  );
  const saveAnswer = sqlite.prepare(
    `UPDATE attempt_answers SET points = ?, points_max = ?, is_correct = ?
      WHERE attempt_id = ? AND question_id = ?`,
  );
  const saveAttempt = sqlite.prepare(
    `UPDATE attempts SET score_points = ?, score_max = ?, score_percent = ?, score_breakdown_json = ?
      WHERE id = ?`,
  );

  const changed: RegradedAttempt[] = [];

  const run = () => {
    for (const attempt of attempts) {
      const snapshots = parseSnapshots(attempt.snapshotJson);
      const rules = parseScoringRules(attempt.scoringJson);
      const answers = new Map((getAnswers.all(attempt.id) as AnswerRow[]).map((a) => [a.questionId, a]));

      const scored: ScoredItem[] = [];
      const items: RegradedItem[] = [];
      const updates: { questionId: string; points: number; pointsMax: number; isCorrect: boolean }[] = [];

      for (const questionId of parseIdList(attempt.orderJson)) {
        const row = getQuestion.get(questionId) as QuestionRow | undefined;
        if (!row) continue;
        const stored = answers.get(questionId);
        const item = effectiveItem(row, snapshots[questionId]);
        const base = {
          questionId,
          subject: row.subject as Subject,
          domain: row.contentDomain,
          competency: row.competency,
        };

        if (item.type !== 'isian' || !item.answer || !stored) {
          // Not re-marked: as stored, exactly as grading left it.
          scored.push({
            ...base,
            points: stored?.points ?? 0,
            pointsMax: stored?.pointsMax ?? 1,
            isCorrect: Boolean(stored?.isCorrect),
          });
          continue;
        }

        const response = parseResponse(stored.responseJson);
        const result = scoreItem(item.type, item.answer, response, rules, {
          unit: item.body?.kind === 'isian' ? item.body.unit : undefined,
          stem: row.stemMd,
        });
        scored.push({ ...base, points: result.points, pointsMax: result.pointsMax, isCorrect: result.isCorrect });

        const oldPoints = stored.points ?? 0;
        if (Math.abs(oldPoints - result.points) > EPSILON || Boolean(stored.isCorrect) !== result.isCorrect) {
          items.push({
            questionId,
            typed: response?.kind === 'isian' ? response.text : '',
            oldPoints,
            newPoints: result.points,
          });
          updates.push({ questionId, ...result });
        }
      }

      if (items.length === 0) continue;
      const total = scoreAttempt(scored);
      changed.push({
        attemptId: attempt.id,
        student: attempt.student,
        assignment: attempt.judul,
        oldPercent: attempt.percent ?? 0,
        newPercent: total.percent,
        items,
      });

      if (options.apply) {
        for (const u of updates) saveAnswer.run(u.points, u.pointsMax, u.isCorrect ? 1 : 0, attempt.id, u.questionId);
        saveAttempt.run(
          total.points,
          total.pointsMax,
          total.percent,
          JSON.stringify({ bySubject: total.bySubject, byDomain: total.byDomain, byCompetency: total.byCompetency }),
          attempt.id,
        );
      }
    }
  };

  // All or nothing: a failure halfway leaves every score as it was.
  if (options.apply) sqlite.transaction(run)();
  else run();

  return { attemptsChecked: attempts.length, changed };
}
