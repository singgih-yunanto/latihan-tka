import type { Database } from 'better-sqlite3';

/**
 * Who may see whose data.
 *
 * Written as direct SQL against better-sqlite3, like src/domain/draw.ts, so the
 * rules can be exercised in tests against an in-memory database without any
 * Next.js request context.
 *
 * Every rule funnels through `visibleStudentIds`. Keeping one source of truth
 * matters more here than anywhere else in the codebase: if a page and an action
 * disagree about who a parent may see, the action wins and the page is a lie.
 */

export const ROLES = ['admin', 'parent', 'student'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  parent: 'Orang tua',
  student: 'Murid',
};

/** The home page each role lands on after signing in. */
export const ROLE_HOME: Record<Role, string> = {
  admin: '/admin',
  parent: '/wali',
  student: '/u',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export type Actor = {
  id: number;
  nama: string;
  role: Role;
  mustChangePassword: boolean;
};

/**
 * The student ids this actor may read.
 *
 * Deactivated students are included: their past results stay readable.
 * Use `assignableStudentIds` when handing out new work.
 *
 * admin   -> every student
 * parent  -> only the children linked to them
 * student -> only themselves
 */
export function visibleStudentIds(sqlite: Database, actor: Actor): number[] {
  if (actor.role === 'student') return [actor.id];

  if (actor.role === 'admin') {
    const rows = sqlite
      .prepare("SELECT id FROM users WHERE role = 'student' ORDER BY nama")
      .all() as { id: number }[];
    return rows.map((r) => r.id);
  }

  const rows = sqlite
    .prepare(
      `SELECT u.id
         FROM parent_children pc
         JOIN users u ON u.id = pc.student_id
        WHERE pc.parent_id = ? AND u.role = 'student'
        ORDER BY u.nama`,
    )
    .all(actor.id) as { id: number }[];
  return rows.map((r) => r.id);
}

/**
 * The students this actor may give new work to: visible and still active.
 * With an exam, only the students enrolled in it.
 */
export function assignableStudentIds(sqlite: Database, actor: Actor, examId?: string): number[] {
  if (actor.role === 'student') return [];
  const visible = visibleStudentIds(sqlite, actor);
  if (visible.length === 0) return [];
  const placeholders = visible.map(() => '?').join(',');
  const rows = (
    examId === undefined
      ? sqlite.prepare(`SELECT id FROM users WHERE aktif = 1 AND id IN (${placeholders})`).all(...visible)
      : sqlite
          .prepare(
            `SELECT u.id FROM users u
               JOIN exam_students es ON es.student_id = u.id AND es.exam_id = ?
              WHERE u.aktif = 1 AND u.id IN (${placeholders})`,
          )
          .all(examId, ...visible)
  ) as { id: number }[];
  const allowed = new Set(rows.map((r) => r.id));
  return visible.filter((id) => allowed.has(id));
}

/**
 * Enrolment: which exams a student follows. Only enrolled students can be
 * given work in an exam or appear on its ranking board.
 */
export function enrolledStudentIds(sqlite: Database, examId: string): number[] {
  return (
    sqlite.prepare('SELECT student_id FROM exam_students WHERE exam_id = ?').all(examId) as {
      student_id: number;
    }[]
  ).map((r) => r.student_id);
}

/** Exam ids each of these students follows. */
export function examsOfStudents(sqlite: Database, studentIds: readonly number[]): Map<number, string[]> {
  const out = new Map<number, string[]>();
  if (studentIds.length === 0) return out;
  const rows = sqlite
    .prepare(
      `SELECT student_id, exam_id FROM exam_students
        WHERE student_id IN (${studentIds.map(() => '?').join(',')})`,
    )
    .all(...studentIds) as { student_id: number; exam_id: string }[];
  for (const row of rows) out.set(row.student_id, [...(out.get(row.student_id) ?? []), row.exam_id]);
  return out;
}

export function setEnrolment(sqlite: Database, examId: string, studentId: number, enrolled: boolean): void {
  if (enrolled) {
    sqlite
      .prepare(
        `INSERT INTO exam_students (exam_id, student_id, created_at) VALUES (?, ?, unixepoch())
         ON CONFLICT(exam_id, student_id) DO NOTHING`,
      )
      .run(examId, studentId);
  } else {
    sqlite.prepare('DELETE FROM exam_students WHERE exam_id = ? AND student_id = ?').run(examId, studentId);
  }
}

/** A new student follows the given exams, or every active one when none are named. */
export function enrolNewStudent(sqlite: Database, studentId: number, examIds?: readonly string[]): void {
  const ids =
    examIds ??
    (sqlite.prepare('SELECT id FROM exams WHERE aktif = 1').all() as { id: string }[]).map((r) => r.id);
  for (const examId of ids) setEnrolment(sqlite, examId, studentId, true);
}

export function canAccessStudent(sqlite: Database, actor: Actor, studentId: number): boolean {
  if (actor.role === 'admin') return true;
  if (actor.role === 'student') return actor.id === studentId;

  const row = sqlite
    .prepare('SELECT 1 AS ok FROM parent_children WHERE parent_id = ? AND student_id = ?')
    .get(actor.id, studentId) as { ok: number } | undefined;
  return Boolean(row);
}

/** The owner of an attempt, or null when the attempt does not exist. */
export function attemptOwner(sqlite: Database, attemptId: number): number | null {
  const row = sqlite.prepare('SELECT user_id FROM attempts WHERE id = ?').get(attemptId) as
    | { user_id: number }
    | undefined;
  return row ? row.user_id : null;
}

export function canAccessAttempt(sqlite: Database, actor: Actor, attemptId: number): boolean {
  const owner = attemptOwner(sqlite, attemptId);
  if (owner === null) return false;
  return canAccessStudent(sqlite, actor, owner);
}

/**
 * Only the student themselves may answer. An admin or parent looking at a
 * child's work must not be able to alter it.
 */
export function canWorkOnAttempt(sqlite: Database, actor: Actor, attemptId: number): boolean {
  if (actor.role !== 'student') return false;
  return attemptOwner(sqlite, attemptId) === actor.id;
}

/** Admins may touch any assignment; a parent only the ones they created. */
export function canManageAssignment(
  sqlite: Database,
  actor: Actor,
  assignmentId: number,
): boolean {
  if (actor.role === 'admin') return true;
  if (actor.role !== 'parent') return false;

  const row = sqlite.prepare('SELECT created_by FROM assignments WHERE id = ?').get(assignmentId) as
    | { created_by: number | null }
    | undefined;
  return Boolean(row && row.created_by === actor.id);
}

/** The parents linked to a student, for display in the admin panel. */
export function parentsOfStudent(sqlite: Database, studentId: number): { id: number; nama: string }[] {
  return sqlite
    .prepare(
      `SELECT u.id, u.nama
         FROM parent_children pc
         JOIN users u ON u.id = pc.parent_id
        WHERE pc.student_id = ?
        ORDER BY u.nama`,
    )
    .all(studentId) as { id: number; nama: string }[];
}
