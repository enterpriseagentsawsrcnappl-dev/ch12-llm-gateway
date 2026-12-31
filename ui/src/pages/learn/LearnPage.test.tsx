import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QUESTIONS } from '../../content/quizzes';
import { renderAt } from '../../test/render';
import { LearnPage } from './LearnPage';

describe('Check My Understanding', () => {
  it('renders every question with four options', () => {
    renderAt(<LearnPage />, '/learn');
    expect(screen.getAllByRole('radio')).toHaveLength(QUESTIONS.length * 4);
    expect(screen.getByText(`${QUESTIONS.length} questions answerable from this project's code and README. Choose an option to see the answer.`, { exact: false })).toBeTruthy();
  });

  it('gives feedback and updates the score when an option is chosen', () => {
    renderAt(<LearnPage />, '/learn');
    const q = QUESTIONS[0];
    const radios = screen.getAllByRole('radio').slice(0, 4);
    fireEvent.click(radios[q.answer]);
    expect(screen.getByTestId('quiz-feedback').textContent).toContain('Correct.');
    expect(screen.getByText(/correct of 1 answered/).parentElement?.textContent).toBe('1 correct of 1 answered');
  });

  it('marks a wrong choice and keeps the correct answer visible', () => {
    renderAt(<LearnPage />, '/learn');
    const q = QUESTIONS[1];
    const wrong = (q.answer + 1) % 4;
    const group = screen.getAllByRole('radio').slice(4, 8);
    fireEvent.click(group[wrong]);
    expect(screen.getByTestId('quiz-feedback').textContent).toContain('Not quite.');
    expect(group[wrong].closest('label')!.classList.contains('is-wrong')).toBe(true);
    expect(group[q.answer].closest('label')!.classList.contains('is-right')).toBe(true);
    expect(screen.getByText(/correct of 1 answered/).parentElement?.textContent).toBe('0 correct of 1 answered');
  });
});
