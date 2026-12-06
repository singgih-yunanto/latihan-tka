import fs from 'node:fs';
import path from 'node:path';
import {
  bankFileSchema,
  examQuestionIssues,
  type BankFile,
  type BankQuestion,
  type BankStimulus,
} from '../src/domain/question';
import { examDefinitionSchema, subjectSpec, type ExamDefinition } from '../src/domain/exam';
import { fingerprintOf } from '../src/domain/fingerprint';
import { svgRemovals } from '../src/lib/svg-sanitize';

/**
 * Shared bank loading and checking between bank:validate and bank:sync.
 *
 * Layout: one folder per exam, content/exams/<id>/, holding exam.json (the
 * definition) and bank/*.json (the items). The folder decides which exam a
 * bank file belongs to. Raster figures are shared in content/assets.
 */

export const EXAMS_DIR = path.resolve(process.cwd(), 'content/exams');
export const ASSETS_DIR = path.resolve(process.cwd(), 'content/assets');
export const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public/bank-assets');

export type LoadedExam = {
  /** Shown in messages, e.g. "tka-sd/exam.json". */
  file: string;
  definition: ExamDefinition;
};

export type LoadedFile = {
  /** Shown in messages, e.g. "tka-sd/bank/mtk-data-01.json". */
  file: string;
  examId: string;
  data: BankFile;
};

export type BankIssue = {
  file: string;
  where: string;
  message: string;
};

function readJson(full: string, file: string, issues: BankIssue[]): unknown {
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (error) {
    issues.push({ file, where: '-', message: `invalid JSON: ${(error as Error).message}` });
    return undefined;
  }
}

function pushZodIssues(file: string, error: { issues: { path: (string | number)[]; message: string }[] }, issues: BankIssue[]) {
  for (const issue of error.issues) {
    issues.push({ file, where: issue.path.join('.') || '-', message: issue.message });
  }
}

/** Exam folders in name order. */
export function listExamDirs(): string[] {
  if (!fs.existsSync(EXAMS_DIR)) return [];
  return fs
    .readdirSync(EXAMS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/**
 * Load every exam and its bank files; problems are returned rather than
 * thrown. A bank file whose exam.json is broken is skipped, since nothing in
 * it can be checked without the definition.
 */
export function loadBank(): { exams: LoadedExam[]; files: LoadedFile[]; issues: BankIssue[] } {
  const exams: LoadedExam[] = [];
  const files: LoadedFile[] = [];
  const issues: BankIssue[] = [];

  for (const dir of listExamDirs()) {
    const examFile = `${dir}/exam.json`;
    const examPath = path.join(EXAMS_DIR, dir, 'exam.json');
    if (!fs.existsSync(examPath)) {
      issues.push({ file: examFile, where: '-', message: 'missing: every exam folder needs an exam.json' });
      continue;
    }
    const raw = readJson(examPath, examFile, issues);
    if (raw === undefined) continue;
    const parsed = examDefinitionSchema.safeParse(raw);
    if (!parsed.success) {
      pushZodIssues(examFile, parsed.error, issues);
      continue;
    }
    if (parsed.data.id !== dir) {
      issues.push({ file: examFile, where: 'id', message: `id "${parsed.data.id}" must match its folder name "${dir}"` });
      continue;
    }
    exams.push({ file: examFile, definition: parsed.data });

    const bankDir = path.join(EXAMS_DIR, dir, 'bank');
    if (!fs.existsSync(bankDir)) continue;
    for (const name of fs.readdirSync(bankDir).filter((f) => f.endsWith('.json')).sort()) {
      const file = `${dir}/bank/${name}`;
      const rawFile = readJson(path.join(bankDir, name), file, issues);
      if (rawFile === undefined) continue;
      const bank = bankFileSchema.safeParse(rawFile);
      if (!bank.success) {
        pushZodIssues(file, bank.error, issues);
        continue;
      }
      files.push({ file, examId: dir, data: bank.data });
    }
  }

  return { exams, files, issues };
}

/** Subjects, strands, competencies and formats checked against each file's exam. */
export function examIssues(exams: readonly LoadedExam[], files: readonly LoadedFile[]): BankIssue[] {
  const byId = new Map(exams.map((e) => [e.definition.id, e.definition]));
  const issues: BankIssue[] = [];
  for (const { file, examId, data } of files) {
    const exam = byId.get(examId);
    if (!exam) continue;
    for (const stimulus of data.stimuli) {
      if (!subjectSpec(exam, stimulus.subject)) {
        issues.push({ file, where: stimulus.id, message: `unknown subject "${stimulus.subject}" for exam ${examId}` });
      }
    }
    for (const question of data.questions) {
      for (const message of examQuestionIssues(exam, question)) {
        issues.push({ file, where: question.id, message });
      }
    }
  }
  return issues;
}

/** Checks that are only possible once every file has been read. */
export function crossFileIssues(files: readonly LoadedFile[]): BankIssue[] {
  const issues: BankIssue[] = [];
  const questionIds = new Map<string, string>();
  const stimulusIds = new Map<string, { file: string; examId: string }>();
  const fingerprints = new Map<string, string>();

  for (const { file, examId, data } of files) {
    for (const stimulus of data.stimuli) {
      const seen = stimulusIds.get(stimulus.id);
      if (seen) {
        issues.push({ file, where: stimulus.id, message: `stimulus id already used in ${seen.file}` });
      } else {
        stimulusIds.set(stimulus.id, { file, examId });
      }
    }
  }

  // Ids and fingerprints are unique across every exam: questions share one
  // table, and a student's history is judged by both.
  for (const { file, examId, data } of files) {
    for (const question of data.questions) {
      const seen = questionIds.get(question.id);
      if (seen) {
        issues.push({ file, where: question.id, message: `question id already used in ${seen}` });
      } else {
        questionIds.set(question.id, file);
      }

      const stimulus = question.stimulusId ? stimulusIds.get(question.stimulusId) : undefined;
      if (question.stimulusId && !stimulus) {
        issues.push({
          file,
          where: question.id,
          message: `references stimulus "${question.stimulusId}", which is not in the bank`,
        });
      } else if (stimulus && stimulus.examId !== examId) {
        issues.push({
          file,
          where: question.id,
          message: `references stimulus "${question.stimulusId}" from exam ${stimulus.examId}`,
        });
      }

      const fp = fingerprintOf(question);
      const kembar = fingerprints.get(fp);
      if (kembar) {
        issues.push({ file, where: question.id, message: `content duplicates question ${kembar}` });
      } else {
        fingerprints.set(fp, question.id);
      }
    }
  }

  return issues;
}

/**
 * Every inline SVG must come through the render-time sanitiser untouched. The
 * regex checks in the schema catch the common mistakes with readable messages;
 * this is the authoritative allowlist, the same one the pages apply.
 */
export function svgSanitizerIssues(files: readonly LoadedFile[]): BankIssue[] {
  const issues: BankIssue[] = [];
  const visit = (file: string, where: string, value: unknown) => {
    if (!value || typeof value !== 'object') return;
    const node = value as Record<string, unknown>;
    if (node.kind === 'svg' && typeof node.svg === 'string') {
      for (const message of new Set(svgRemovals(node.svg))) {
        issues.push({ file, where, message: `SVG: ${message}` });
      }
      return;
    }
    for (const child of Object.values(node)) visit(file, where, child);
  };
  for (const { file, data } of files) {
    for (const stimulus of data.stimuli) visit(file, stimulus.id, stimulus);
    for (const question of data.questions) visit(file, question.id, question);
  }
  return issues;
}

/** Raster figures referenced but missing from content/assets. */
export function missingAssetIssues(files: readonly LoadedFile[]): BankIssue[] {
  const issues: BankIssue[] = [];
  const check = (file: string, where: string, src: string) => {
    const full = path.resolve(ASSETS_DIR, src);
    if (!full.startsWith(ASSETS_DIR)) {
      issues.push({ file, where, message: `src "${src}" points outside content/assets` });
      return;
    }
    if (!fs.existsSync(full)) {
      issues.push({ file, where, message: `figure file "${src}" not found in content/assets` });
    }
  };

  for (const { file, data } of files) {
    for (const stimulus of data.stimuli) {
      if (stimulus.figure?.kind === 'image') check(file, stimulus.id, stimulus.figure.src);
    }
    for (const question of data.questions) {
      if (question.figure?.kind === 'image') check(file, question.id, question.figure.src);
      if (question.explanationFigure?.kind === 'image') {
        check(file, question.id, question.explanationFigure.src);
      }
      for (const choice of question.choices ?? []) {
        if (choice.figure?.kind === 'image') check(file, `${question.id}/${choice.id}`, choice.figure.src);
      }
      for (const statement of question.statements ?? []) {
        if (statement.figure?.kind === 'image') {
          check(file, `${question.id}/${statement.id}`, statement.figure.src);
        }
      }
    }
  }
  return issues;
}

export function allQuestions(
  files: readonly LoadedFile[],
): { examId: string; batch: string; question: BankQuestion }[] {
  return files.flatMap(({ examId, data }) =>
    data.questions.map((question) => ({ examId, batch: data.batch, question })),
  );
}

export function allStimuli(
  files: readonly LoadedFile[],
): { examId: string; batch: string; stimulus: BankStimulus }[] {
  return files.flatMap(({ examId, data }) =>
    data.stimuli.map((stimulus) => ({ examId, batch: data.batch, stimulus })),
  );
}

/** Run every check. Used by bank:validate and by npm test. */
export function validateBank(): { exams: LoadedExam[]; files: LoadedFile[]; issues: BankIssue[] } {
  const { exams, files, issues } = loadBank();
  return {
    exams,
    files,
    issues: [
      ...issues,
      ...examIssues(exams, files),
      ...crossFileIssues(files),
      ...missingAssetIssues(files),
      ...svgSanitizerIssues(files),
    ],
  };
}
