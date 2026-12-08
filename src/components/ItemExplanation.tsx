import { Figure } from '@/components/Figure';
import { ReportQuestionButton } from '@/components/ReportQuestionButton';
import type { ReviewExtras, RunnerQuestion } from '@/lib/attempt';
import { isAnswered, type AnswerKey, type Response } from '@/domain/question';
import { gradeIsian, isianKeyText } from '@/domain/isian';
import { subjectBadge } from '@/lib/ui';

/**
 * One reviewed item: stem, figure, the options marked with key and pick, and
 * the explanation. Shared by the student's results page and the supervisor's
 * review, which differ only in wording ("Jawabanmu" vs "Jawaban murid").
 */

/** Whether an option is part of the answer key. */
function isKey(answer: AnswerKey, choiceId: string): boolean {
  if (answer.kind === 'single') return answer.correct === choiceId;
  if (answer.kind === 'multi') return answer.correct.includes(choiceId);
  return false;
}

/** Whether the student picked that option. */
function isPicked(response: Response | undefined, choiceId: string): boolean {
  if (!response) return false;
  if (response.kind === 'single') return response.choice === choiceId;
  if (response.kind === 'multi') return response.choices.includes(choiceId);
  return false;
}

type Props = {
  number: number;
  question: RunnerQuestion;
  extra: ReviewExtras | undefined;
  response: Response | undefined;
  points?: number | null;
  /** "Jawabanmu" for the student, "Jawaban murid" for a supervisor. */
  pickedLabel: string;
  attemptId: number;
};

export function ItemExplanation({
  number,
  question,
  extra,
  response,
  points,
  pickedLabel,
  attemptId,
}: Props) {
  return (
    <li className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">Soal {number}</span>
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${subjectBadge(question.subject)}`}
        >
          {question.subjectLabel}
        </span>
        {!response || !isAnswered(response) ? (
          <span className="rounded-md bg-surface2 px-2 py-0.5 text-xs text-muted">Tidak dijawab</span>
        ) : null}
        {points !== undefined && points !== null ? (
          <span className="ml-auto text-xs font-semibold text-muted">
            {Math.round(points * 100) / 100} poin
          </span>
        ) : null}
      </div>

      {question.stimulus ? (
        <details className="mb-3 rounded-xl bg-surface2 p-3">
          <summary className="cursor-pointer text-sm font-semibold">
            Teks bacaan: {question.stimulus.title}
          </summary>
          <div
            className="prose-soal mt-3 text-sm"
            dangerouslySetInnerHTML={{ __html: question.stimulus.bodyHtml }}
          />
        </details>
      ) : null}

      <div
        className="prose-soal text-[15px]"
        dangerouslySetInnerHTML={{ __html: question.stemHtml }}
      />
      {question.figure ? (
        <Figure figure={question.figure.figure} safeSvg={question.figure.safeSvg} className="mt-3" />
      ) : null}

      {question.choices && extra ? (
        <ul className="mt-4 space-y-2">
          {question.choices.map((choice, ci) => {
            const kunci = isKey(extra.answer, choice.id);
            const dipilih = isPicked(response, choice.id);
            return (
              <li
                key={choice.id}
                className={`flex flex-wrap items-start gap-x-3 gap-y-1 rounded-xl border p-3 sm:flex-nowrap ${
                  kunci ? 'border-ok bg-oksoft' : dipilih ? 'border-bad bg-badsoft' : 'border-line'
                }`}
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface2 text-xs font-bold">
                  {String.fromCharCode(65 + ci)}
                </span>
                <span className="min-w-0 flex-1">
                  {choice.figure ? (
                    <Figure
                      figure={choice.figure.figure}
                      safeSvg={choice.figure.safeSvg}
                      className="mb-2 max-w-[12rem]"
                    />
                  ) : null}
                  <span
                    className="prose-soal block text-sm"
                    dangerouslySetInnerHTML={{ __html: choice.html }}
                  />
                </span>
                {kunci || dipilih ? (
                  // Under the choice on a phone, so the choice text keeps the width.
                  <span className="basis-full pl-9 text-xs font-semibold sm:shrink-0 sm:basis-auto sm:pl-0">
                    {kunci ? <span className="text-ok">Kunci</span> : null}
                    {dipilih && !kunci ? <span className="text-bad">{pickedLabel}</span> : null}
                    {dipilih && kunci ? <span className="text-ok"> · dipilih</span> : null}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {question.statements && question.categories && extra?.answer.kind === 'kategori' ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm sm:min-w-[20rem]">
            <thead>
              <tr>
                <th className="border-b border-line p-2 text-left">Pernyataan</th>
                <th className="border-b border-line p-2 text-center">{pickedLabel}</th>
                <th className="border-b border-line p-2 text-center">Kunci</th>
              </tr>
            </thead>
            <tbody>
              {question.statements.map((statement) => {
                const kunci =
                  extra.answer.kind === 'kategori' ? extra.answer.correct[statement.id] : undefined;
                const pilih = response?.kind === 'kategori' ? response.picks[statement.id] : undefined;
                const labelOf = (id?: string) =>
                  question.categories?.find((c) => c.id === id)?.label ?? '-';
                return (
                  <tr key={statement.id}>
                    <td className="border-b border-line p-2 break-words">
                      <span dangerouslySetInnerHTML={{ __html: statement.html }} />
                    </td>
                    <td
                      className={`border-b border-line p-2 text-center font-semibold ${
                        kunci === pilih ? 'text-ok' : 'text-bad'
                      }`}
                    >
                      {labelOf(pilih)}
                    </td>
                    <td className="border-b border-line p-2 text-center font-semibold text-ok">
                      {labelOf(kunci)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {extra?.answer.kind === 'isian' ? (
        <IsianReview
          answer={extra.answer}
          response={response}
          unit={question.isian?.unit ?? undefined}
          stem={extra.stem}
          points={points}
          pickedLabel={pickedLabel}
        />
      ) : null}

      {extra ? (
        <div className="mt-4 rounded-xl bg-brandsoft p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-brand">Pembahasan</p>
          <div
            className="prose-soal text-sm"
            dangerouslySetInnerHTML={{ __html: extra.explanationHtml }}
          />
          {extra.explanationFigure ? (
            <Figure
              figure={extra.explanationFigure.figure}
              safeSvg={extra.explanationFigure.safeSvg}
              className="mt-3"
            />
          ) : null}
        </div>
      ) : null}

      <ReportQuestionButton attemptId={attemptId} questionId={question.id} />
    </li>
  );
}

/** A typed answer next to its key. Green when it earned the full point. */
function IsianReview({
  answer,
  response,
  unit,
  stem,
  points,
  pickedLabel,
}: {
  answer: Extract<AnswerKey, { kind: 'isian' }>;
  response: Response | undefined;
  unit?: string;
  stem?: string;
  points?: number | null;
  pickedLabel: string;
}) {
  const typed = response?.kind === 'isian' ? response.text.trim() : '';
  // The stored points decide once graded; before that, grade on the spot.
  const benar =
    points !== undefined && points !== null ? points >= 1 : gradeIsian(answer.spec, typed, { unit, stem }).isCorrect;
  const tone = typed ? (benar ? 'border-ok bg-oksoft' : 'border-bad bg-badsoft') : 'border-line';
  // Show the unit after a bare number, as the student saw it beside the box.
  const withUnit =
    unit && answer.spec.mode === 'number' && !typed.toLowerCase().endsWith(unit.toLowerCase())
      ? `${typed} ${unit}`
      : typed;
  return (
    <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
      <div className={`rounded-xl border p-3 ${tone}`}>
        <dt className="text-xs font-semibold text-muted">{pickedLabel}</dt>
        <dd dir="auto" className="mt-1 font-semibold break-words">
          {typed ? withUnit : '-'}
        </dd>
      </div>
      <div className="rounded-xl border border-ok bg-oksoft p-3">
        <dt className="text-xs font-semibold text-muted">Kunci</dt>
        <dd dir="auto" className="mt-1 font-semibold break-words text-ok">{isianKeyText(answer.spec, unit)}</dd>
      </div>
    </dl>
  );
}
