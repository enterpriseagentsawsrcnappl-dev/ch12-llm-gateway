import { useMemo, useState } from 'react';
import { QUESTIONS } from '../../content/quizzes';
import { Card, PageHeader } from '../../components/ui';

/** Check My Understanding: multiple choice, one correct answer each, feedback on selection. */
export function LearnPage() {
  const [picked, setPicked] = useState<Record<string, number>>({});
  const answered = Object.keys(picked).length;
  const correct = useMemo(
    () => QUESTIONS.filter((q) => picked[q.id] === q.answer).length,
    [picked],
  );

  return (
    <>
      <PageHeader
        eyebrow="Learn"
        title="Check My Understanding"
        subtitle={`${QUESTIONS.length} questions answerable from this project's code and README. Choose an option to see the answer.`}
      />

      <Card className="kpi" delay={0}>
        <p className="kpi-label">Score</p>
        <div className="kpi-value" aria-live="polite">{correct} <span className="small muted">correct of {answered} answered</span></div>
        <div className="pipeline-track" role="progressbar" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={answered} aria-label="Questions answered">
          <div className="pipeline-fill" style={{ width: `${(answered / QUESTIONS.length) * 100}%` }} />
        </div>
      </Card>

      {QUESTIONS.map((q, qi) => {
        const choice = picked[q.id];
        const done = choice !== undefined;
        return (
          <Card key={q.id} delay={Math.min(60 + qi * 40, 400)} className="quiz-card" title={`${qi + 1}. ${q.question}`}>
            <fieldset className="quiz-options">
              <legend className="sr-only">{q.question}</legend>
              {q.options.map((opt, oi) => {
                const isRight = oi === q.answer;
                const state = !done ? '' : isRight ? 'is-right' : choice === oi ? 'is-wrong' : '';
                return (
                  <label key={opt} className={`quiz-option ${state}`}>
                    <input
                      type="radio"
                      name={q.id}
                      value={oi}
                      checked={choice === oi}
                      onChange={() => setPicked((p) => ({ ...p, [q.id]: oi }))}
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </fieldset>
            {done && (
              <p className={`small quiz-feedback enter ${choice === q.answer ? 'good-text' : 'bad-text'}`} data-testid="quiz-feedback">
                {choice === q.answer ? 'Correct. ' : 'Not quite. '}
                {q.explanation}
              </p>
            )}
          </Card>
        );
      })}
    </>
  );
}
