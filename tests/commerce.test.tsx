import * as React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CommerceClient } from '@/components/features/commerce/commerce-client';
const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({ apiRequest: request }));
beforeEach(() => { request.mockReset(); request.mockImplementation(async (path: string) => path.endsWith('/metrics') ? { coursePurchases: 2, enrollments: 3, enrolledStudents: 2, bookings: 1, pendingVerification: 4, revenue: [{ purpose: 'COURSE', currency: 'INR', _sum: { amountMinor: 10000 } }], sessions: [{ id: 'class', title: 'Live meditation', available: 5, reserved: 1, confirmed: 2 }] } : path.endsWith('/products') ? [] : { items: [], total: 0 }); });
function show() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CommerceClient /></QueryClientProvider>); }
it('renders verified metrics and separate reserved seat counts from the API', async () => {
  show(); expect(await screen.findByText('COURSE: INR 100.00')).toBeInTheDocument(); expect(screen.getByText('Live meditation: 5 available · 1 reserved · 2 confirmed')).toBeInTheDocument(); expect(screen.getByText('No matching purchases.')).toBeInTheDocument();
});
it('passes category filters to the ledger without inventing purchases', async () => {
  show(); await screen.findByText('Purchase ledger'); fireEvent.change(screen.getByLabelText('Purchase category'), { target: { value: 'LIVE_SESSION' } });
  await waitFor(() => expect(request.mock.calls.some(([path]) => String(path).includes('purpose=LIVE_SESSION'))).toBe(true));
});
