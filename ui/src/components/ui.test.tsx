import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { ApiError } from '../api/client';
import { BarRow, Card, CountUp, EmptyState, ErrorBanner, PageHeader, Skeleton, StatusPill, TabBar, ToastProvider, useToast } from './ui';

describe('layout primitives', () => {
  it('renders a page header with eyebrow, title and actions', () => {
    render(<PageHeader eyebrow="Gateway" title="Overview" subtitle="Sub" actions={<button type="button">Act</button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeTruthy();
    expect(screen.getByText('Gateway')).toBeTruthy();
    expect(screen.getByText('Sub')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Act' })).toBeTruthy();
  });

  it('renders a card with a title and an aside', () => {
    render(<Card title="Budget" aside={<span>tenant</span>}>body</Card>);
    expect(screen.getByRole('heading', { level: 2, name: 'Budget' })).toBeTruthy();
    expect(screen.getByText('tenant')).toBeTruthy();
    expect(screen.getByText('body')).toBeTruthy();
  });

  it('shows skeleton lines, an empty state and a status pill with its tone', () => {
    const { container } = render(<Skeleton lines={2} />);
    expect(container.querySelectorAll('.skeleton-line')).toHaveLength(2);
    render(<EmptyState title="Nothing" text="Try again" icon="glossary" />);
    expect(screen.getByRole('heading', { level: 3, name: 'Nothing' })).toBeTruthy();
    render(<StatusPill status="enabled" />);
    expect(document.querySelector('.pill-good')).toBeTruthy();
    render(<StatusPill status="custom_state" label="custom" />);
    expect(screen.getByText('custom')).toBeTruthy();
  });
});

describe('ErrorBanner', () => {
  it('shows the API error code and message in an alert, with a retry button', () => {
    let retried = false;
    render(<ErrorBanner error={new ApiError(429, 'REQUEST_TOKEN_BUDGET_EXCEEDED', 'over budget')} onRetry={() => { retried = true; }} />);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('REQUEST_TOKEN_BUDGET_EXCEEDED (HTTP 429): over budget');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retried).toBe(true);
  });

  it('renders nothing without an error', () => {
    const { container } = render(<ErrorBanner error={null} />);
    expect(container.textContent).toBe('');
  });
});

describe('TabBar', () => {
  it('switches the selected tab and reports the choice', () => {
    function Harness() {
      const [tab, setTab] = useState<'a' | 'b'>('a');
      return <TabBar label="Sections" active={tab} onChange={setTab} tabs={[{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }]} />;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    expect(screen.getByRole('tab', { name: 'Beta' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('figures', () => {
  it('shows the final count at once when reduced motion is requested', () => {
    render(<CountUp value={42} />);
    expect(screen.getByText('42')).toBeTruthy();
  });

  it('draws a bar with its display text and clamps the width', () => {
    const { container } = render(<BarRow label="Tokens used" value={300} max={200} display="300 of 200" tone="warn" />);
    expect(screen.getByText('300 of 200')).toBeTruthy();
    const fill = container.querySelector('.bar-fill') as HTMLElement | null;
    expect(fill?.style.width).toBe('100%');
  });
});

describe('ToastProvider', () => {
  it('shows a toast message pushed with useToast', async () => {
    function Pusher() {
      const toast = useToast();
      return <button type="button" onClick={() => toast('Saved', 'good')}>Push</button>;
    }
    render(<ToastProvider><Pusher /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Push' }));
    await waitFor(() => expect(screen.getByText('Saved')).toBeTruthy());
  });
});
