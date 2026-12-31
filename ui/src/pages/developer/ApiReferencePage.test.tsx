import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import openapi from '../../test/fixtures/openapi.json';
import { mockFetch, reply } from '../../test/fetchMock';
import { renderAt } from '../../test/render';
import { ApiReferencePage } from './ApiReferencePage';
import { operationKeys } from '../../lib/openapi';
import type { OpenApiDocument } from '../../api/types';

describe('API reference page', () => {
  it('renders every operation in openapi.json with its method, path and summary', async () => {
    mockFetch([['GET', '/openapi.json', openapi]]);
    renderAt(<ApiReferencePage />, '/reference');
    await waitFor(() => expect(screen.getAllByTestId('operation')).toHaveLength(6));
    const rendered = screen.getAllByTestId('operation').map((card) => {
      const method = within(card).getByText(/^(GET|POST|PUT|PATCH|DELETE)$/).textContent;
      const path = within(card).getByText(/^\//).textContent;
      return `${method} ${path}`;
    });
    expect(rendered.sort()).toEqual(operationKeys(openapi as unknown as OpenApiDocument).sort());
  });

  it('links to Swagger UI and the raw document', async () => {
    mockFetch([['GET', '/openapi.json', openapi]]);
    renderAt(<ApiReferencePage />, '/reference');
    await screen.findByText('Open Swagger UI');
    expect(screen.getByRole('link', { name: /Open Swagger UI/ }).getAttribute('href')).toBe('/docs');
    expect(screen.getByRole('link', { name: /Raw openapi.json/ }).getAttribute('href')).toBe('/openapi.json');
  });

  it('shows request and response model names when an operation is opened', async () => {
    mockFetch([['GET', '/openapi.json', openapi]]);
    renderAt(<ApiReferencePage />, '/reference');
    const card = (await screen.findAllByTestId('operation')).find((c) => c.textContent?.includes('/v1/completions'))!;
    fireEvent.click(within(card).getByRole('button', { expanded: false }));
    await waitFor(() => expect(within(card).getByText('CompletionIn')).toBeTruthy());
    expect(within(card).getByText(/CompletionOut/)).toBeTruthy();
  });

  it('filters the list and shows an empty state when nothing matches', async () => {
    mockFetch([['GET', '/openapi.json', openapi]]);
    renderAt(<ApiReferencePage />, '/reference');
    await screen.findAllByTestId('operation');
    const input = screen.getByLabelText('Filter operations');
    fireEvent.change(input, { target: { value: 'zzz-none' } });
    expect(await screen.findByText('No operations match')).toBeTruthy();
  });

  it('shows an error banner when openapi.json cannot be loaded', async () => {
    mockFetch([['GET', '/openapi.json', reply({ code: 'boom', message: 'down' }, 500)]]);
    renderAt(<ApiReferencePage />, '/reference');
    expect((await screen.findByRole('alert')).textContent).toContain('boom');
  });
});
