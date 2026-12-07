import type { Database } from 'better-sqlite3';
import { z } from 'zod';

/**
 * Ujian (exams) and the rules that hold for every one of them.
 *
 * An exam -- TKA SD, a school tryout, another entrance test -- is data, not
 * code: its definition lives in content/exams/<id>/exam.json and bank:sync
 * copies it into the `exams` table. That definition lists the subjects with
 * their strands, competencies and bank targets, the size and length of the real
 * paper, and how the exam is scored. Adding an exam therefore needs new content
 * files only, never a rebuild.
 *
 * What stays global lives here as constants: the three question formats and
 * the three difficulty levels. Subject, strand and competency keys are scoped
 * to their exam, so two exams may both have a `matematika` subject.
 *
 * Keys stay in Indonesian: they are stored in the database and shown in the
 * Indonesian user interface. Nothing here may import server-only modules,
 * because client components use the types and label helpers.
 */

export const QUESTION_TYPES = ['pg', 'pgk_multi', 'pgk_kategori', 'isian'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** The formats an exam uses when its definition does not list them; isian is opt-in. */
export const DEFAULT_QUESTION_TYPES: QuestionType[] = ['pg', 'pgk_multi', 'pgk_kategori'];

export const DIFFICULTIES = ['mudah', 'sedang', 'sulit'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** A subject key, unique within its exam only. */
export type Subject = string;

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  pg: 'Pilihan ganda',
  pgk_multi: 'PG kompleks (banyak jawaban)',
  pgk_kategori: 'PG kompleks (kategori)',
  isian: 'Isian singkat',
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  sulit: 'Sulit',
};

/** Format mix used when an exam does not set its own. */
export const DEFAULT_TYPE_MIX: Record<QuestionType, number> = {
  pg: 0.7,
  pgk_multi: 0.2,
  pgk_kategori: 0.1,
  isian: 0,
};

/** Difficulty mix used when an exam does not set its own. */
export const DEFAULT_DIFFICULTY_MIX: Record<Difficulty, number> = {
  mudah: 0.3,
  sedang: 0.5,
  sulit: 0.2,
};

/** Students with fewer answered questions than this in a scope are not ranked yet. */
export const DEFAULT_MIN_RANKING_ITEMS = 20;

/**
 * How an exam turns answers into points. Every item is worth at most 1 point.
 *
 * - partialCredit: pgk_multi and pgk_kategori earn part of a point for a
 *   partly right answer; when false they are all-or-nothing.
 * - wrongPenalty: points taken off for a wrong (not blank) pg answer, for
 *   exams with negative marking. 0 means none.
 */
export const scoringRulesSchema = z.object({
  partialCredit: z.boolean().default(true),
  wrongPenalty: z.number().min(0).max(1).default(0),
});
export type ScoringRules = z.infer<typeof scoringRulesSchema>;

/** TKA's rules, and the fallback for assignments made before rules were stored. */
export const DEFAULT_SCORING: ScoringRules = { partialCredit: true, wrongPenalty: 0 };

/** Read assignments.scoring_json, falling back to the defaults. */
export function parseScoringRules(json: string | null | undefined): ScoringRules {
  if (!json) return DEFAULT_SCORING;
  try {
    const parsed = scoringRulesSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : DEFAULT_SCORING;
  } catch {
    return DEFAULT_SCORING;
  }
}

const key = z
  .string()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9_]+$/, 'lowercase letters, digits and underscores only');

const mix = <K extends string>(keys: readonly [K, ...K[]]) =>
  z
    .record(z.enum(keys), z.number().min(0))
    .refine((m) => Object.keys(m).length > 0, 'at least one entry')
    .refine(
      (m) => Math.abs((Object.values(m) as number[]).reduce((s, v) => s + v, 0) - 1) < 0.01,
      'the shares must add up to 1',
    );

const domainSchema = z.object({ key, label: z.string().min(1), target: z.number().int().min(0) });
const competencySchema = z.object({ key, label: z.string().min(1) });

const subjectSchema = z
  .object({
    key,
    label: z.string().min(1),
    /** A shorter label for tight spaces; the label when absent. */
    short: z.string().min(1).optional(),
    /** The official framework is not published yet; the strands are our own. */
    provisional: z.boolean().default(false),
    /** Items in one real paper of this subject. */
    itemsInRealExam: z.number().int().positive(),
    /** Minutes allowed for one real paper of this subject. */
    minutesInRealExam: z.number().positive(),
    /** How many items the bank aims to hold for this subject. */
    bankTarget: z.number().int().min(0),
    domains: z.array(domainSchema).min(1),
    competencies: z.array(competencySchema).min(1),
  })
  .superRefine((s, ctx) => {
    const dup = (list: { key: string }[]) => new Set(list.map((x) => x.key)).size !== list.length;
    if (dup(s.domains)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'duplicate strand key', path: ['domains'] });
    if (dup(s.competencies)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'duplicate competency key', path: ['competencies'] });
    }
  });

export const examIdSchema = z
  .string()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9-]+$/, 'lowercase letters, digits and hyphens only');

export const examDefinitionSchema = z
  .object({
    id: examIdSchema,
    nama: z.string().min(2).max(60),
    deskripsi: z.string().max(500).optional(),
    /** Position in lists; lower comes first. */
    urutan: z.number().int().default(100),
    /** An inactive exam keeps its results but takes no new assignments. */
    aktif: z.boolean().default(true),
    subjects: z.array(subjectSchema).min(1),
    questionTypes: z.array(z.enum(QUESTION_TYPES)).min(1).default([...DEFAULT_QUESTION_TYPES]),
    typeMix: mix(QUESTION_TYPES).optional(),
    difficultyMix: mix(DIFFICULTIES).optional(),
    scoring: scoringRulesSchema.default(DEFAULT_SCORING),
    ranking: z.object({ minItems: z.number().int().min(1).default(DEFAULT_MIN_RANKING_ITEMS) }).default({}),
  })
  .superRefine((exam, ctx) => {
    if (new Set(exam.subjects.map((s) => s.key)).size !== exam.subjects.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'duplicate subject key', path: ['subjects'] });
    }
  });

export type ExamDefinition = z.infer<typeof examDefinitionSchema>;
export type SubjectSpec = ExamDefinition['subjects'][number];

/** Parse a stored or written definition; null when it does not hold up. */
export function parseExamDefinition(value: unknown): ExamDefinition | null {
  const parsed = examDefinitionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function subjectSpec(exam: ExamDefinition, subject: string): SubjectSpec | undefined {
  return exam.subjects.find((s) => s.key === subject);
}

export function isSubjectOf(exam: ExamDefinition, subject: unknown): subject is Subject {
  return typeof subject === 'string' && exam.subjects.some((s) => s.key === subject);
}

export function subjectLabel(exam: ExamDefinition | null | undefined, subject: string): string {
  return (exam && subjectSpec(exam, subject)?.label) ?? subject;
}

export function subjectShort(exam: ExamDefinition | null | undefined, subject: string): string {
  const spec = exam && subjectSpec(exam, subject);
  return spec ? (spec.short ?? spec.label) : subject;
}

export function domainLabel(exam: ExamDefinition | null | undefined, subject: string, domain: string): string {
  return (exam && subjectSpec(exam, subject)?.domains.find((d) => d.key === domain)?.label) ?? domain;
}

export function competencyLabel(
  exam: ExamDefinition | null | undefined,
  subject: string,
  competency: string,
): string {
  return (exam && subjectSpec(exam, subject)?.competencies.find((c) => c.key === competency)?.label) ?? competency;
}

export function typeMixOf(exam: ExamDefinition): Record<QuestionType, number> {
  return { ...Object.fromEntries(QUESTION_TYPES.map((t) => [t, 0])), ...(exam.typeMix ?? DEFAULT_TYPE_MIX) } as Record<
    QuestionType,
    number
  >;
}

export function difficultyMixOf(exam: ExamDefinition): Record<Difficulty, number> {
  return {
    ...Object.fromEntries(DIFFICULTIES.map((d) => [d, 0])),
    ...(exam.difficultyMix ?? DEFAULT_DIFFICULTY_MIX),
  } as Record<Difficulty, number>;
}

/** Seconds per item in the real paper of this subject; 150 for TKA. */
export function secondsPerItem(exam: ExamDefinition, subject: string): number {
  const spec = subjectSpec(exam, subject);
  return spec ? (spec.minutesInRealExam * 60) / spec.itemsInRealExam : 0;
}

/**
 * Time a real sitting of these sections would get: each subject at its own
 * real-exam pace. Rounded to whole seconds.
 */
export function examSeconds(
  exam: ExamDefinition,
  sections: readonly { subject: string; jumlahSoal: number }[],
): number {
  const total = sections.reduce(
    (sum, s) => sum + Math.max(0, Math.trunc(s.jumlahSoal)) * secondsPerItem(exam, s.subject),
    0,
  );
  return Math.round(total);
}

/**
 * Every exam in the database, in display order. A row whose stored definition
 * no longer parses is skipped rather than allowed to break a page.
 */
export function listExams(sqlite: Database, { activeOnly = false } = {}): ExamDefinition[] {
  const rows = sqlite
    .prepare(
      `SELECT definition_json, aktif FROM exams
        ${activeOnly ? 'WHERE aktif = 1' : ''}
        ORDER BY urutan, nama`,
    )
    .all() as { definition_json: string; aktif: number }[];
  return rows.flatMap((row) => {
    const exam = readDefinition(row.definition_json);
    return exam ? [{ ...exam, aktif: row.aktif === 1 }] : [];
  });
}

export function getExam(sqlite: Database, id: string): ExamDefinition | null {
  const row = sqlite.prepare('SELECT definition_json, aktif FROM exams WHERE id = ?').get(id) as
    | { definition_json: string; aktif: number }
    | undefined;
  if (!row) return null;
  const exam = readDefinition(row.definition_json);
  return exam ? { ...exam, aktif: row.aktif === 1 } : null;
}

/** Exams by id, for pages that label rows from several exams. */
export function examMap(sqlite: Database): Map<string, ExamDefinition> {
  return new Map(listExams(sqlite).map((exam) => [exam.id, exam]));
}

function readDefinition(json: string): ExamDefinition | null {
  try {
    return parseExamDefinition(JSON.parse(json));
  } catch {
    return null;
  }
}
