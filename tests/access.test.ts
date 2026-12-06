import { describe, expect, it } from 'vitest';
import {
  assignableStudentIds,
  enrolNewStudent,
  enrolledStudentIds,
  examsOfStudents,
  setEnrolment,
  type Actor,
} from '../src/domain/access';
import { addUser, linkParent, makeTestDb, seedExam, tkaExam } from './helpers/testDb';

const admin = (id: number): Actor => ({ id, nama: 'Admin', role: 'admin', mustChangePassword: false });

describe('exam enrolment', () => {
  it('offers only enrolled, active students for an exam', () => {
    const sqlite = makeTestDb();
    const adminId = addUser(sqlite, 'Admin', 'admin');
    const dina = addUser(sqlite, 'Dina');
    const bayu = addUser(sqlite, 'Bayu');
    const rani = addUser(sqlite, 'Rani');
    setEnrolment(sqlite, 'tryout', bayu, true);
    setEnrolment(sqlite, 'tryout', rani, true);
    sqlite.prepare('UPDATE users SET aktif = 0 WHERE id = ?').run(rani);

    expect(assignableStudentIds(sqlite, admin(adminId), 'tryout')).toEqual([bayu]);
    expect(assignableStudentIds(sqlite, admin(adminId), 'tka-sd').sort()).toEqual([bayu, dina].sort());
    // Without an exam the old rule holds: every active visible student.
    expect(assignableStudentIds(sqlite, admin(adminId)).sort()).toEqual([bayu, dina].sort());
  });

  it("keeps a parent to their own children within an exam", () => {
    const sqlite = makeTestDb();
    const ayah = addUser(sqlite, 'Ayah', 'parent');
    const dina = addUser(sqlite, 'Dina');
    addUser(sqlite, 'Bayu');
    linkParent(sqlite, ayah, dina);
    const parent: Actor = { id: ayah, nama: 'Ayah', role: 'parent', mustChangePassword: false };

    expect(assignableStudentIds(sqlite, parent, 'tka-sd')).toEqual([dina]);
    setEnrolment(sqlite, 'tka-sd', dina, false);
    expect(assignableStudentIds(sqlite, parent, 'tka-sd')).toEqual([]);
  });

  it('enrols a new student in every active exam unless told otherwise', () => {
    const sqlite = makeTestDb();
    seedExam(sqlite);
    seedExam(sqlite, { ...tkaExam(), id: 'tryout', nama: 'Tryout' });
    seedExam(sqlite, { ...tkaExam(), id: 'lama', nama: 'Lama', aktif: false });
    const dina = Number(
      sqlite.prepare("INSERT INTO users (nama, role) VALUES ('Dina', 'student')").run().lastInsertRowid,
    );
    const bayu = Number(
      sqlite.prepare("INSERT INTO users (nama, role) VALUES ('Bayu', 'student')").run().lastInsertRowid,
    );

    enrolNewStudent(sqlite, dina);
    enrolNewStudent(sqlite, bayu, ['tryout']);

    const byStudent = examsOfStudents(sqlite, [dina, bayu]);
    expect(byStudent.get(dina)?.sort()).toEqual(['tka-sd', 'tryout']);
    expect(byStudent.get(bayu)).toEqual(['tryout']);
    expect(enrolledStudentIds(sqlite, 'lama')).toEqual([]);
  });

  it('is idempotent and removes cleanly', () => {
    const sqlite = makeTestDb();
    const dina = addUser(sqlite, 'Dina');
    setEnrolment(sqlite, 'tka-sd', dina, true);
    expect(enrolledStudentIds(sqlite, 'tka-sd')).toEqual([dina]);
    setEnrolment(sqlite, 'tka-sd', dina, false);
    setEnrolment(sqlite, 'tka-sd', dina, false);
    expect(enrolledStudentIds(sqlite, 'tka-sd')).toEqual([]);
  });
});
