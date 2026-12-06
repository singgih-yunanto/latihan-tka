import { describe, expect, it } from 'vitest';
import {
  getExam,
  listExams,
  parseExamDefinition,
  parseScoringRules,
  subjectLabel,
  type ExamDefinition,
} from '../src/domain/exam';
import { makeTestDb, seedExam, tkaExam } from './helpers/testDb';

const TKA = tkaExam();

describe('exam definitions', () => {
  it('reads the TKA SD definition with its defaults', () => {
    expect(TKA.subjects.map((s) => s.key)).toEqual(['bahasa_indonesia', 'matematika', 'ipas']);
    expect(TKA.scoring).toEqual({ partialCredit: true, wrongPenalty: 0 });
    expect(TKA.ranking.minItems).toBe(20);
  });

  it('rejects duplicate subject keys and mixes that do not add up', () => {
    expect(parseExamDefinition({ ...TKA, subjects: [TKA.subjects[0], TKA.subjects[0]] })).toBeNull();
    expect(parseExamDefinition({ ...TKA, difficultyMix: { mudah: 0.5, sedang: 0.2 } })).toBeNull();
    expect(parseExamDefinition({ ...TKA, id: 'Bad Id' })).toBeNull();
  });

  it('falls back to the TKA rules for an assignment without stored ones', () => {
    expect(parseScoringRules(null)).toEqual({ partialCredit: true, wrongPenalty: 0 });
    expect(parseScoringRules('not json')).toEqual({ partialCredit: true, wrongPenalty: 0 });
    expect(parseScoringRules('{"partialCredit":false,"wrongPenalty":0.25}')).toEqual({
      partialCredit: false,
      wrongPenalty: 0.25,
    });
  });

  it('labels an unknown subject by its key instead of failing', () => {
    expect(subjectLabel(TKA, 'matematika')).toBe('Matematika');
    expect(subjectLabel(TKA, 'kimia')).toBe('kimia');
    expect(subjectLabel(null, 'kimia')).toBe('kimia');
  });
});

describe('exams in the database', () => {
  it('lists in display order and skips a corrupt stored definition', () => {
    const sqlite = makeTestDb();
    const other: ExamDefinition = { ...TKA, id: 'lain', nama: 'Ujian Lain', urutan: 0, aktif: false };
    seedExam(sqlite);
    seedExam(sqlite, other);
    sqlite
      .prepare("INSERT INTO exams (id, nama, definition_json) VALUES ('rusak', 'Rusak', '{not json')")
      .run();

    expect(listExams(sqlite).map((e) => e.id)).toEqual(['lain', 'tka-sd']);
    expect(listExams(sqlite, { activeOnly: true }).map((e) => e.id)).toEqual(['tka-sd']);
    expect(getExam(sqlite, 'lain')?.aktif).toBe(false);
    expect(getExam(sqlite, 'rusak')).toBeNull();
  });
});
