import Link from 'next/link';
import { sqlite } from '@/db/client';
import { setRankingEnabled, setRankingHidden } from '@/actions/ranking';
import { ActionForm } from '@/components/ActionForm';
import { examsOfStudents, visibleStudentIds } from '@/domain/access';
import { isSubjectOf, listExams, subjectShort, type ExamDefinition, type Subject } from '@/domain/exam';
import {
  RANKING_WINDOW_DAYS,
  computeRanking,
  windowStart,
  type RankingRow,
} from '@/domain/ranking';
import { displayScore } from '@/domain/scoring';
import { isRankingEnabled } from '@/domain/settings';
import type { SessionUser } from '@/lib/auth';
import { closeExpiredFor } from '@/lib/grading';
import { avatarClass, initials, scoreTone } from '@/lib/ui';

/**
 * The shared ranking board, for every role, one board per exam.
 *
 * Students and parents see every ranked child here -- the one deliberate read
 * across families -- so the board shows aggregates only and links nowhere.
 * The admin gets the same board plus the on/off switch and per-student hiding.
 */

type Mapel = Subject | 'semua';
type Periode = '30' | 'semua';

export type RankingSearch = { ujian?: string; mapel?: string; periode?: string };

function parseSearch(search: RankingSearch, exam: ExamDefinition): { mapel: Mapel; periode: Periode } {
  const mapel = isSubjectOf(exam, search.mapel) ? search.mapel : 'semua';
  const periode = search.periode === 'semua' ? 'semua' : '30';
  return { mapel, periode };
}

/**
 * Exams worth a tab: active ones, plus inactive ones that still have finished
 * work to rank. A student or parent only sees the exams they (or their
 * children) follow.
 */
function boardExams(actor: SessionUser): ExamDefinition[] {
  const withWork = new Set(
    (
      sqlite
        .prepare(
          `SELECT DISTINCT s.exam_id FROM attempts a JOIN assignments s ON s.id = a.assignment_id
            WHERE a.status = 'selesai'`,
        )
        .all() as { exam_id: string }[]
    ).map((r) => r.exam_id),
  );
  const shown = listExams(sqlite).filter((exam) => exam.aktif || withWork.has(exam.id));
  if (actor.role === 'admin') return shown;
  const followed = new Set([...examsOfStudents(sqlite, visibleStudentIds(sqlite, actor)).values()].flat());
  return shown.filter((exam) => followed.has(exam.id));
}

type Props = {
  actor: SessionUser;
  basePath: string;
  search: RankingSearch;
};

const MEDAL = ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-900', 'bg-orange-300 text-orange-950'];

export function RankingView({ actor, basePath, search }: Props) {
  const isAdmin = actor.role === 'admin';
  const enabled = isRankingEnabled(sqlite);

  if (!enabled && !isAdmin) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Peringkat</h1>
        <p className="mt-6 rounded-2xl border border-line bg-surface p-8 text-center text-muted">
          Peringkat sedang dinonaktifkan oleh admin.
        </p>
      </div>
    );
  }

  const exams = boardExams(actor);
  const exam = exams.find((e) => e.id === search.ujian) ?? exams[0];
  if (!exam) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Peringkat</h1>
        <p className="mt-6 rounded-2xl border border-line bg-surface p-8 text-center text-muted">
          {isAdmin ? (
            <>
              Belum ada ujian. Jalankan <code>npm run bank:sync</code> di server.
            </>
          ) : (
            'Belum ada ujian yang diikuti. Admin mengaturnya di Kelola akun.'
          )}
        </p>
      </div>
    );
  }
  const minItems = exam.ranking.minItems;
  const { mapel, periode } = parseSearch(search, exam);
  const since = periode === '30' ? windowStart(RANKING_WINDOW_DAYS) : null;

  // Lapsed attempts are graded first, so they count on the board.
  closeExpiredFor(null);
  const { ranked, unqualified } = computeRanking(sqlite, {
    examId: exam.id,
    subject: mapel === 'semua' ? null : mapel,
    since,
    minItems,
  });

  const mine = new Set(isAdmin ? [] : visibleStudentIds(sqlite, actor));
  const myRows = [...ranked, ...unqualified].filter((r) => mine.has(r.studentId));
  const hidden = isAdmin
    ? (sqlite
        .prepare("SELECT id, nama FROM users WHERE role = 'student' AND ranking_hidden = 1 ORDER BY nama")
        .all() as { id: number; nama: string }[])
    : [];

  const href = (next: Partial<{ ujian: string; mapel: Mapel; periode: Periode }>) => {
    const params = new URLSearchParams({
      ujian: next.ujian ?? exam.id,
      // Subjects belong to one exam, so switching exams starts from "Semua".
      mapel: next.ujian ? 'semua' : (next.mapel ?? mapel),
      periode: next.periode ?? periode,
    });
    return `${basePath}?${params}`;
  };
  const tab = (active: boolean) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      active ? 'bg-brand text-white' : 'border border-line text-muted hover:border-brand hover:text-ink'
    }`;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Peringkat</h1>
          <p className="mt-1 text-sm text-muted">
            Rata-rata nilai dari semua tugas {exam.nama} yang sudah selesai. Murid masuk peringkat
            setelah mengerjakan minimal {minItems} soal.
          </p>
        </div>
        {isAdmin ? (
          <ActionForm action={setRankingEnabled}>
            <input type="hidden" name="enabled" value={enabled ? '0' : '1'} />
            <button
              type="submit"
              className="rounded-lg border border-line px-3 py-2 text-sm font-medium transition hover:border-brand"
            >
              {enabled ? 'Nonaktifkan peringkat' : 'Aktifkan peringkat'}
            </button>
          </ActionForm>
        ) : null}
      </div>

      {isAdmin && !enabled ? (
        <p role="status" className="mt-4 rounded-xl bg-warnsoft px-4 py-3 text-sm text-warn">
          Peringkat sedang <strong>nonaktif</strong>: murid dan orang tua tidak bisa membukanya.
        </p>
      ) : null}

      {exams.length > 1 ? (
        <nav aria-label="Ujian" className="mt-5 -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {exams.map((e) => (
            <Link key={e.id} href={href({ ujian: e.id })} className={`shrink-0 ${tab(e.id === exam.id)}`}>
              {e.nama}
            </Link>
          ))}
        </nav>
      ) : null}
      <nav aria-label="Mata pelajaran" className={`${exams.length > 1 ? 'mt-2' : 'mt-5'} flex flex-wrap gap-2`}>
        <Link href={href({ mapel: 'semua' })} className={tab(mapel === 'semua')}>
          Semua mapel
        </Link>
        {exam.subjects.map(({ key }) => (
          <Link key={key} href={href({ mapel: key })} className={tab(mapel === key)}>
            {subjectShort(exam, key)}
          </Link>
        ))}
      </nav>
      <nav aria-label="Periode" className="mt-2 flex flex-wrap gap-2">
        <Link href={href({ periode: '30' })} className={tab(periode === '30')}>
          {RANKING_WINDOW_DAYS} hari terakhir
        </Link>
        <Link href={href({ periode: 'semua' })} className={tab(periode === 'semua')}>
          Sepanjang waktu
        </Link>
      </nav>

      {myRows.length > 0 ? (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {myRows.map((row) => (
            <li key={row.studentId} className="rounded-2xl border border-brand/40 bg-brandsoft p-4">
              <p className="text-sm text-muted">
                {actor.role === 'student' ? 'Peringkat kamu' : `Peringkat ${row.nama}`}
              </p>
              {row.rank > 0 ? (
                <p className="mt-1 text-2xl font-bold">
                  {row.rank} <span className="text-base font-medium text-muted">dari {ranked.length}</span>
                </p>
              ) : (
                <p className="mt-1 font-semibold">
                  Belum masuk peringkat · {row.items}/{minItems} soal
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {ranked.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-line bg-surface p-8 text-center text-muted">
          Belum ada murid yang masuk peringkat untuk pilihan ini.
        </p>
      ) : (
        <ol className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {ranked.map((row) => (
            <BoardRow key={row.studentId} row={row} highlight={mine.has(row.studentId)} isAdmin={isAdmin} />
          ))}
        </ol>
      )}

      {unqualified.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-sm font-semibold text-muted">Belum cukup soal</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {unqualified.map((row) => (
              <li
                key={row.studentId}
                className={`rounded-full border px-3 py-1 text-sm ${
                  mine.has(row.studentId) ? 'border-brand/50 bg-brandsoft' : 'border-line'
                }`}
              >
                {row.nama} <span className="text-muted">· {row.items}/{minItems}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {isAdmin && hidden.length > 0 ? (
        <section className="mt-6">
          <h2 className="text-sm font-semibold text-muted">Disembunyikan dari peringkat</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {hidden.map((student) => (
              <li key={student.id} className="flex items-center gap-2 rounded-full border border-line py-1 pr-1 pl-3 text-sm">
                {student.nama}
                <ActionForm action={setRankingHidden}>
                  <input type="hidden" name="id" value={student.id} />
                  <input type="hidden" name="hidden" value="0" />
                  <button type="submit" className="min-h-8 rounded-full bg-surface2 px-3 py-1.5 text-xs font-medium hover:text-brand">
                    Tampilkan lagi
                  </button>
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="mt-6 text-xs text-muted">
        Setiap murid mendapat soal berbeda, jadi peringkat adalah gambaran, bukan nilai resmi.
      </p>
    </div>
  );
}

function BoardRow({ row, highlight, isAdmin }: { row: RankingRow; highlight: boolean; isAdmin: boolean }) {
  return (
    <li className={`flex items-center gap-3 px-4 py-3 ${highlight ? 'bg-brandsoft' : ''}`}>
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          MEDAL[row.rank - 1] ?? 'bg-surface2 text-muted'
        }`}
        aria-label={`Peringkat ${row.rank}`}
      >
        {row.rank}
      </span>
      <span
        className={`h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${
          // The admin row also carries a button; on a phone the avatar gives way to the name.
          isAdmin ? 'hidden sm:flex' : 'flex'
        } ${avatarClass(row.avatarWarna)}`}
        aria-hidden="true"
      >
        {initials(row.nama)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${highlight ? 'font-bold' : 'font-medium'}`}>{row.nama}</span>
        <span className="block text-xs text-muted">
          {row.items} soal · {row.attempts} tugas
        </span>
      </span>
      <span className={`shrink-0 text-lg font-bold tabular-nums ${scoreTone(row.percent)}`}>
        {displayScore(row.percent)}
      </span>
      {isAdmin ? (
        <ActionForm action={setRankingHidden}>
          <input type="hidden" name="id" value={row.studentId} />
          <input type="hidden" name="hidden" value="1" />
          <button
            type="submit"
            className="min-h-9 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-brand hover:text-ink"
          >
            Sembunyikan
          </button>
        </ActionForm>
      ) : null}
    </li>
  );
}
