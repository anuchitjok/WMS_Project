import { describe, expect, test, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

/**
 * Regression test for a screen that rendered nothing at all.
 *
 * `loading` starts true, and load() returned early when there was no taskId
 * without ever clearing it. The skeleton therefore stayed up forever and the
 * "Task not found" message below it was unreachable — the page measured 0
 * characters of text and 0 controls on production.
 *
 * Nothing caught it: it compiles, it builds, it throws no error. It is only
 * visible if something actually renders the page without a taskId, which is
 * what this test does.
 */
const searchParams = { get: vi.fn() };
vi.mock('next/navigation', () => ({
  useSearchParams: () => searchParams,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

const get = vi.fn();
vi.mock('@/lib/api', () => ({
  fulfillmentApi: { get: (...a: unknown[]) => get(...a) },
  labelsApi: { shipmentLabel: vi.fn() },
  localizeError: (e: unknown) => String(e),
}));

import Page from './page';

describe('/shipment-detail with no taskId in the URL', () => {
  beforeEach(() => {
    searchParams.get.mockReturnValue(null);
    get.mockReset();
  });

  test('tells the user the task was not found instead of showing nothing', async () => {
    render(<Page />);
    await waitFor(() => {
      expect(screen.getByText(/not found/i)).toBeTruthy();
    });
  });

  test('does not leave a loading skeleton up forever', async () => {
    const { container } = render(<Page />);
    await waitFor(() => expect(screen.getByText(/not found/i)).toBeTruthy());
    expect(container.querySelectorAll('.animate-pulse').length).toBe(0);
  });

  test('renders something a person can read', async () => {
    const { container } = render(<Page />);
    await waitFor(() => expect(screen.getByText(/not found/i)).toBeTruthy());
    expect((container.textContent ?? '').trim().length).toBeGreaterThan(0);
  });

  test('never asks the API for a task when there is no id', async () => {
    render(<Page />);
    await waitFor(() => expect(screen.getByText(/not found/i)).toBeTruthy());
    expect(get).not.toHaveBeenCalled();
  });
});
