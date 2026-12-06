import { inArray } from 'drizzle-orm';
import { db, sqlite } from '@/db/client';
import { users } from '@/db/schema';
import { assignableStudentIds, enrolledStudentIds, type Actor } from '@/domain/access';
import { countPool } from '@/domain/draw';
import { getExam, listExams, subjectSpec, type Subject } from '@/domain/exam';
import type { AssignmentPreset, ExamOption } from '@/components/AssignmentForm';

/**
 * Everything the assignment form needs, shared by the admin and parent pages.
 *
 * The student list is scoped through `assignableStudentIds`, the same rule
 * `createAssignment` enforces, so the form never offers a child the action
 * would then refuse.
 */
export function assignmentFormData(actor: Actor) {
  // Only exams that take new work; drawable items only, retired ones are not counted.
  const exams: ExamOption[] = listExams(sqlite, { activeOnly: true }).map((exam) => ({
    exam,
    tersedia: Object.fromEntries(exam.subjects.map((s) => [s.key, countPool(sqlite, exam.id, s.key)])),
    // Only students who follow the exam are offered for it.
    studentIds: enrolledStudentIds(sqlite, exam.id),
  }));

  const ids = assignableStudentIds(sqlite, actor);
  const students =
    ids.length === 0
      ? []
      : db
          .select({ id: users.id, nama: users.nama })
          .from(users)
          .where(inArray(users.id, ids))
          .orderBy(users.nama)
          .all();

  return { exams, students };
}

/** Items per strand in a remedial practice built from "Latih bagian terlemah". */
export const REMEDIAL_PER_STRAND = 5;

/**
 * Reads a pre-filled form from the URL:
 *   ?ujian=tka-sd&untuk=12&latih=matematika:bilangan,ipas:energi_gaya
 * Unknown exams, subjects and strands are ignored, so a stale link degrades to
 * an empty form rather than an error. Without `ujian` the strands are read
 * against TKA SD, which is what links made before exams existed meant.
 */
export function presetFromSearch(params: {
  ujian?: string;
  untuk?: string;
  latih?: string;
}): AssignmentPreset | undefined {
  const userId = Number(params.untuk);
  const exam = getExam(sqlite, params.ujian ?? 'tka-sd');
  const pairs = (params.latih ?? '')
    .split(',')
    .map((pair) => pair.split(':'))
    .filter(
      (pair): pair is [Subject, string] =>
        pair.length === 2 &&
        exam !== null &&
        Boolean(subjectSpec(exam, pair[0])?.domains.some((d) => d.key === pair[1])),
    );
  if (!Number.isInteger(userId) && pairs.length === 0) return undefined;

  const bySubject = new Map<Subject, string[]>();
  for (const [subject, domain] of pairs) {
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), domain]);
  }

  return {
    examId: exam?.id,
    judul: pairs.length ? 'Latihan bagian yang masih lemah' : undefined,
    userIds: Number.isInteger(userId) && userId > 0 ? [userId] : undefined,
    sections: [...bySubject.entries()].map(([subject, domains]) => ({
      subject,
      domains,
      jumlahSoal: domains.length * REMEDIAL_PER_STRAND,
    })),
  };
}
