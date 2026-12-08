import { openSqlite } from '../src/db/client';
import { resolveDbPath } from '../src/db/path';
import { displayScore } from '../src/domain/scoring';
import { regradeIsian } from '../src/domain/regrade';
import { requireMigrated } from './db-ready';

/**
 * Re-marks the short typed answers (isian) of finished attempts with the
 * current matching rules, after the grader has been fixed.
 *
 *   npm run grade:isian                      # show what would change, write nothing
 *   npm run grade:isian -- --apply           # write the changes
 *   npm run grade:isian -- --attempt 12 13   # only these attempts
 *
 * Only isian items change; every other item keeps its points. Back up first on
 * the server (deploy/tka-run.sh db:backup).
 */

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function main() {
  const args = process.argv.slice(2);
  const apply = args.includes('--apply');
  const at = args.indexOf('--attempt');
  const attemptIds =
    at >= 0
      ? args
          .slice(at + 1)
          .filter((a) => !a.startsWith('--'))
          .map((a) => Number(a))
      : [];
  if (at >= 0 && (attemptIds.length === 0 || attemptIds.some((id) => !Number.isInteger(id) || id <= 0))) {
    fail('--attempt takes one or more attempt ids, e.g. --attempt 12 13');
  }

  const dbPath = resolveDbPath();
  const sqlite = openSqlite(dbPath);
  requireMigrated(sqlite, dbPath);

  const report = regradeIsian(sqlite, { apply, attemptIds });
  sqlite.close();

  console.log(`Finished attempts checked: ${report.attemptsChecked}`);
  if (report.changed.length === 0) {
    console.log('No short-answer item would score differently. Nothing to do.');
    return;
  }

  const items = report.changed.reduce((n, a) => n + a.items.length, 0);
  let lowered = 0;
  for (const a of report.changed) {
    console.log(
      `\n#${a.attemptId}  ${a.student} · ${a.assignment}: ${displayScore(a.oldPercent)} → ${displayScore(a.newPercent)}`,
    );
    for (const item of a.items) {
      if (item.newPoints < item.oldPoints) lowered += 1;
      const pts = (p: number) => String(Math.round(p * 100) / 100);
      console.log(`    ${item.questionId}  "${item.typed}"  ${pts(item.oldPoints)} → ${pts(item.newPoints)} poin`);
    }
  }

  console.log(`\n${items} item(s) in ${report.changed.length} attempt(s) score differently.`);
  if (lowered > 0) console.log(`Note: ${lowered} of them would go DOWN. Check those before applying.`);
  console.log(apply ? 'Applied.' : 'Nothing written. Run again with --apply to write these changes.');
}

main();
