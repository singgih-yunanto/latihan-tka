import { describe, expect, it } from 'vitest';
import { allQuestions, validateBank } from '../scripts/bank-lib';
import { subjectSpec } from '../src/domain/exam';
import { fingerprintOf } from '../src/domain/fingerprint';

/**
 * Runs the question bank checks as part of npm test, so a new batch can never
 * slip through in a broken state.
 */

const { exams, files, issues } = validateBank();
const entries = allQuestions(files);
const questions = entries.map(({ question }) => question);
const examById = new Map(exams.map((e) => [e.definition.id, e.definition]));
/** TKA's authoring rules (passages, figures) are its own, not every exam's. */
const tka = entries.filter((e) => e.examId === 'tka-sd').map(({ question }) => question);

describe('question bank files', () => {
  it('pass every schema and cross-file check', () => {
    const summary = issues.map((i) => `${i.file} [${i.where}] ${i.message}`);
    expect(summary).toEqual([]);
  });

  it('contain at least one question', () => {
    expect(questions.length).toBeGreaterThan(0);
  });

  it('never reuse a question id', () => {
    const ids = questions.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('contain no duplicated content', () => {
    const prints = questions.map(fingerprintOf);
    expect(new Set(prints).size).toBe(prints.length);
  });

  it('only use strands and competencies their exam knows', () => {
    for (const { examId, question: q } of entries) {
      const spec = subjectSpec(examById.get(examId)!, q.subject);
      expect(spec, `${q.id}: subject ${q.subject}`).toBeDefined();
      expect(spec!.domains.map((d) => d.key)).toContain(q.domain);
      expect(spec!.competencies.map((c) => c.key)).toContain(q.competency);
    }
  });

  it('has the TKA SD exam', () => {
    expect(examById.has('tka-sd')).toBe(true);
  });

  it('always attach Bahasa Indonesia items to a reading passage', () => {
    const withoutStimulus = tka
      .filter((q) => q.subject === 'bahasa_indonesia' && !q.stimulusId)
      .map((q) => q.id);
    expect(withoutStimulus).toEqual([]);
  });

  it('give every Geometri & Pengukuran and Data & Peluang item a figure', () => {
    const mustHaveFigure = tka.filter(
      (q) =>
        q.subject === 'matematika' &&
        (q.domain === 'geometri_pengukuran' || q.domain === 'data_peluang'),
    );
    const withoutFigure = mustHaveFigure
      .filter((q) => !q.figure && !q.choices?.some((c) => c.figure))
      .map((q) => q.id);
    expect(withoutFigure).toEqual([]);
  });
});

describe('question bank spread', () => {
  const subjects = exams.flatMap(({ definition: exam }) =>
    exam.questionTypes.length > 1 ? exam.subjects.map((s) => [exam.id, s.key] as const) : [],
  );
  it.each(subjects)('%s / %s uses more than one question format', (examId, subject) => {
    const mine = entries.filter((e) => e.examId === examId && e.question.subject === subject);
    if (mine.length === 0) return;
    expect(new Set(mine.map((e) => e.question.type)).size).toBeGreaterThanOrEqual(2);
  });
});
