import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '../../content/glossary';
import { REQUEST_FLOW } from '../../content/codeExplainer';
import { TOOLS } from '../../content/tools';
import { renderAt } from '../../test/render';
import { GlossaryPage } from './GlossaryPage';
import { AboutPage } from './AboutPage';
import { ToolsFrameworksPage } from './ToolsFrameworksPage';
import { CodeExplainerPage } from './CodeExplainerPage';

describe('Term glossary page', () => {
  it('shows every term with its definition and location', () => {
    renderAt(<GlossaryPage />, '/knowledge/glossary');
    expect(screen.getByRole('heading', { level: 1, name: 'Term glossary' })).toBeTruthy();
    for (const g of GLOSSARY) {
      expect(screen.getByRole('heading', { level: 3, name: g.term })).toBeTruthy();
    }
    expect(screen.getAllByText(/^Where:/)).toHaveLength(GLOSSARY.length);
  });

  it('filters by search text and shows an empty state when nothing matches', () => {
    renderAt(<GlossaryPage />, '/knowledge/glossary');
    fireEvent.change(screen.getByLabelText('Search terms'), { target: { value: 'redis' } });
    expect(screen.getByText('No matching terms')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search terms'), { target: { value: 'select_profile' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Deny by default' })).toBeTruthy();
  });
});

describe('About this Project page', () => {
  it('quotes the not-exercised list and shows the status of each acceptance criterion', () => {
    renderAt(<AboutPage />, '/knowledge/about');
    expect(screen.getByRole('heading', { level: 1, name: 'About this Project' })).toBeTruthy();
    expect(screen.getByText(/Live Amazon Bedrock calls/)).toBeTruthy();
    expect(screen.getByText('4 of 5')).toBeTruthy();
    expect(screen.getAllByText('Met offline')).toHaveLength(4);
    expect(screen.getByText('Not started')).toBeTruthy();
  });
});

describe('Tools & Frameworks page', () => {
  it('shows every tool with its version and no Azure entries', () => {
    renderAt(<ToolsFrameworksPage />, '/knowledge/tools');
    expect(screen.getByRole('heading', { level: 1, name: 'Tools & Frameworks' })).toBeTruthy();
    for (const t of TOOLS) {
      expect(screen.getByText(t.name)).toBeTruthy();
    }
    expect(screen.getByText('0.169.0')).toBeTruthy();
    expect(screen.queryByText(/azure/i)).toBeNull();
  });
});

describe('Code explainer page', () => {
  it('shows the file layout by default and the request flow on its tab', () => {
    renderAt(<CodeExplainerPage />, '/knowledge/code');
    expect(screen.getByRole('tabpanel', { name: 'File layout' })).toBeTruthy();
    expect(screen.getByText('app/agent.py')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Request flow' }));
    const flow = screen.getByRole('tabpanel', { name: 'Request flow' });
    expect(within(flow).getAllByRole('listitem')).toHaveLength(REQUEST_FLOW.length);
    expect(within(flow).getByText('Identify the tenant')).toBeTruthy();
  });
});
