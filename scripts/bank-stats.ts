import { DIFFICULTIES, QUESTION_TYPES, difficultyMixOf, typeMixOf } from '../src/domain/exam';
import { allQuestions, validateBank } from './bank-lib';
import type { BankQuestion } from '../src/domain/question';

/**
 * Report question bank coverage against each exam's targets.
 *
 *   npm run bank:stats                  # every exam
 *   npm run bank:stats -- --ujian tka-sd
 */

function bar(actual: number, target: number, width = 22): string {
  if (target <= 0) return '';
  const ratio = Math.min(1, actual / target);
  const filled = Math.round(ratio * width);
  return `${'#'.repeat(filled)}${'.'.repeat(width - filled)}`;
}

function hasFigure(q: BankQuestion): boolean {
  return Boolean(
    q.figure ||
      q.choices?.some((c) => c.figure) ||
      q.statements?.some((s) => s.figure),
  );
}

function main() {
  const flag = process.argv.indexOf('--ujian');
  const only = flag >= 0 ? process.argv[flag + 1] : undefined;

  const { exams, files, issues } = validateBank();
  if (issues.length > 0) {
    console.log(`Note: ${issues.length} problem(s) outstanding (run npm run bank:validate).\n`);
  }
  const chosen = exams.filter((e) => !only || e.definition.id === only);
  if (chosen.length === 0) {
    console.error(`No exam "${only}". Known: ${exams.map((e) => e.definition.id).join(', ')}`);
    process.exit(1);
  }

  for (const { definition: exam } of chosen) {
    const examFiles = files.filter((f) => f.examId === exam.id);
    const questions = allQuestions(examFiles).map(({ question }) => question);
    const typeMix = typeMixOf(exam);
    const difficultyMix = difficultyMixOf(exam);

    const grandTarget = exam.subjects.reduce((sum, s) => sum + s.bankTarget, 0);
    const status = exam.aktif ? '' : ' (inactive)';
    console.log(`${exam.nama.toUpperCase()} [${exam.id}]${status} -- ${questions.length}/${grandTarget} items\n`);

    for (const spec of exam.subjects) {
      const mine = questions.filter((q) => q.subject === spec.key);
      const tag = spec.provisional ? ' (provisional blueprint)' : '';

      console.log(
        `${spec.label.toUpperCase()}${tag}  ${mine.length}/${spec.bankTarget}  ${bar(mine.length, spec.bankTarget)}`,
      );

      console.log('  Strands:');
      for (const domain of spec.domains) {
        const n = mine.filter((q) => q.domain === domain.key).length;
        const mark = n >= domain.target ? ' ' : '!';
        console.log(
          `   ${mark} ${domain.label.padEnd(32)} ${String(n).padStart(3)}/${String(domain.target).padEnd(3)} ${bar(n, domain.target)}`,
        );
      }

      console.log('  Competencies:');
      for (const competency of spec.competencies) {
        const n = mine.filter((q) => q.competency === competency.key).length;
        const share = mine.length > 0 ? Math.round((n / mine.length) * 100) : 0;
        console.log(`     ${competency.label.padEnd(32)} ${String(n).padStart(3)}  (${share}%)`);
      }

      console.log('  Formats:');
      for (const type of QUESTION_TYPES) {
        if (!exam.questionTypes.includes(type)) continue;
        const n = mine.filter((q) => q.type === type).length;
        const target = Math.round(spec.bankTarget * typeMix[type]);
        console.log(`     ${type.padEnd(32)} ${String(n).padStart(3)}/${String(target).padEnd(3)}`);
      }

      console.log('  Difficulty:');
      for (const difficulty of DIFFICULTIES) {
        const n = mine.filter((q) => q.difficulty === difficulty).length;
        const target = Math.round(spec.bankTarget * difficultyMix[difficulty]);
        console.log(`     ${difficulty.padEnd(32)} ${String(n).padStart(3)}/${String(target).padEnd(3)}`);
      }

      const bergambar = mine.filter(hasFigure).length;
      const persen = mine.length > 0 ? Math.round((bergambar / mine.length) * 100) : 0;
      console.log(`  With figures: ${bergambar}/${mine.length} (${persen}%)`);
      console.log('');
    }

    const stimuli = examFiles.flatMap((f) => f.data.stimuli);
    console.log(`Stimuli (reading passages): ${stimuli.length}`);

    const kurang: string[] = [];
    for (const spec of exam.subjects) {
      const mine = questions.filter((q) => q.subject === spec.key);
      for (const domain of spec.domains) {
        const n = mine.filter((q) => q.domain === domain.key).length;
        if (n < domain.target) kurang.push(`${spec.label} / ${domain.label}: ${domain.target - n} short`);
      }
    }

    if (kurang.length > 0) {
      console.log('\nStill short of target:');
      for (const line of kurang) console.log(`  - ${line}`);
    } else {
      console.log('\nEvery strand meets its target.');
    }
    console.log('');
  }
}

main();
