import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { useAsync } from './useAsync';

describe('useAsync', () => {
  it('loads data, then reloads when asked', async () => {
    let calls = 0;
    const { result } = renderHook(() => useAsync(async () => ++calls, []));
    await waitFor(() => expect(result.current.data).toBe(1));
    expect(result.current.loading).toBe(false);
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe(2));
  });

  it('keeps the error and flags a 403 as forbidden', async () => {
    const { result } = renderHook(() => useAsync(async () => { throw new ApiError(403, 'TENANT_UNKNOWN', 'no'); }, []));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.forbidden).toBe(true);
    expect(result.current.data).toBeNull();
  });
});
