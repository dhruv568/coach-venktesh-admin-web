import * as React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoursesClient } from '@/components/features/courses/courses-client';
import { LiveClassesClient, wallTimeToUtcIso } from '@/components/features/live-classes/live-classes-client';
import { LiveSessionFormSchema } from '@/lib/validation/schemas';
const { request, toast } = vi.hoisted(() => ({ request: vi.fn(), toast: vi.fn() }));
vi.mock('@/components/providers/app-providers', () => ({ useAdminUi: () => ({ toast, confirm: vi.fn() }) }));
vi.mock('@/lib/api/client', async (original) => ({ ...await original<object>(), apiRequest: request }));
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  cleanup(); toast.mockReset(); request.mockReset();
  request.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (options?.method === 'POST') return { id: 'created' };
    if (path.includes('/categories')) return { items: [{ id: 'c6f2baba-2c89-4bac-8184-2be9ea11e000', name: 'Practice' }] };
    if (path === '/api/admin/live-sessions/created') return { id: 'created', title: 'Test Live', startAt: '2027-01-15T13:30:00Z', timezone: 'Asia/Kolkata', accessType: 'FREE', sessionStatus: 'SCHEDULED', publicationStatus: 'PUBLISHED', eligibleParticipants: [], registrations: [] };
    return { items: [], total: 0 };
  });
});
function show(component: React.ReactNode) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{component}</QueryClientProvider>);
}
function change(label: string, value: string) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
it('does not offer course creation before categories have loaded', () => {
  request.mockImplementation(() => new Promise(() => {}));
  show(<CoursesClient />);
  expect(screen.getByRole('button', { name: /Create Course/ })).toBeDisabled();
});
it('explains the missing category prerequisite and retains the category creation action', async () => {
  request.mockResolvedValue({ items: [], total: 0 });
  show(<CoursesClient />);
  expect(await screen.findByRole('status')).toHaveTextContent('Create a category first');
  expect(screen.getByRole('button', { name: 'Create Course' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'New Category' })).toBeEnabled();
});
for (const price of ['0', '99.75']) it(`submits a course priced ${price} with blank optional fields`, async () => {
  show(<CoursesClient />);
  await screen.findByText('Practice');
  fireEvent.click(screen.getByRole('button', { name: /Create Course/ }));
  change('Course Title', 'Test Course'); change('Short Description', 'Short description'); change('Full Description', 'Full description');
  change('Selling Price (INR)', price);
  fireEvent.submit(screen.getByLabelText('Course Title').closest('form')!);
  await waitFor(() => expect(request.mock.calls.some(([path, opts]) => path === '/api/admin/courses' && opts?.method === 'POST')).toBe(true));
});
for (const accessType of ['FREE', 'PAID']) it(`sends the backend Zoom creation flag for ${accessType}`, async () => {
  show(<LiveClassesClient />);
  fireEvent.click(screen.getByRole('button', { name: /Schedule Live Class/ }));
  change('Session Title', 'Test Live'); change('Description & Preparation Notes', 'Preparation notes'); change('Date', '2027-01-15');
  change('Access Type', accessType);
  if (accessType === 'PAID') change('Session Fee (INR)', '100');
  fireEvent.submit(screen.getByLabelText('Session Title').closest('form')!);
  await waitFor(() => expect(request.mock.calls.find(([path, opts]) => path === '/api/admin/live-sessions' && opts?.method === 'POST')?.[1].body).toMatchObject({ createZoomMeeting: true, priceMinor: accessType === 'PAID' ? 10000 : 0 }));
});
for (const kind of ['course', 'live']) it(`preserves ${kind} form data on failure and prevents simultaneous submissions`, async () => {
  const original = request.getMockImplementation()!;
  let reject!: (reason: Error) => void;
  request.mockImplementation((path, options) => options?.method === 'POST' ? new Promise((_resolve, fail) => { reject = fail; }) : original(path, options));
  show(kind === 'course' ? <CoursesClient /> : <LiveClassesClient />);
  if (kind === 'course') {
    await screen.findByText('Practice'); fireEvent.click(screen.getByRole('button', { name: /Create Course/ }));
    change('Course Title', 'Preserved Course'); change('Short Description', 'Short description'); change('Full Description', 'Full description');
  } else {
    fireEvent.click(screen.getByRole('button', { name: /Schedule Live Class/ }));
    change('Session Title', 'Preserved Live'); change('Description & Preparation Notes', 'Preparation notes'); change('Date', '2027-01-15');
  }
  const title = screen.getByLabelText(kind === 'course' ? 'Course Title' : 'Session Title');
  const form = title.closest('form')!;
  fireEvent.submit(form); fireEvent.submit(form);
  await waitFor(() => expect(request.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1));
  expect(form.querySelector('button[type="submit"]')).toBeDisabled();
  expect(toast).not.toHaveBeenCalled();
  reject(new Error('Creation failed: test provider unavailable'));
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Creation failed: test provider unavailable', 'error'));
  expect(title).toHaveValue(kind === 'course' ? 'Preserved Course' : 'Preserved Live');
});
it('shows paid class validation without making a request', async () => {
  show(<LiveClassesClient />); fireEvent.click(screen.getByRole('button', { name: /Schedule Live Class/ }));
  change('Session Title', 'Paid Live'); change('Description & Preparation Notes', 'Preparation notes'); change('Date', '2027-01-15'); change('Access Type', 'PAID');
  fireEvent.submit(screen.getByLabelText('Session Title').closest('form')!);
  expect(await screen.findByRole('alert')).toHaveTextContent('Paid sessions require');
  expect(request.mock.calls.some(([, opts]) => opts?.method === 'POST')).toBe(false);
});
it('rejects invalid calendar/timezone inputs and DST gaps; converts IST correctly', () => {
  const valid = { title: 'Live class', description: 'Preparation', instructorName: 'Coach', date: '2027-01-15', time: '19:00', timezone: 'Asia/Kolkata', durationMinutes: 60, capacity: 100, accessType: 'FREE', priceInr: 0, published: true, autoCreateZoom: true };
  expect(LiveSessionFormSchema.safeParse(valid).success).toBe(true);
  for (const patch of [{ date: '2027-02-30' }, { time: '25:00' }, { timezone: 'Invalid/Zone' }, { durationMinutes: 0 }, { capacity: 0 }]) expect(LiveSessionFormSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  expect(wallTimeToUtcIso('2027-01-15', '19:00', 'Asia/Kolkata')).toBe('2027-01-15T13:30:00.000Z');
  expect(() => wallTimeToUtcIso('2027-03-14', '02:30', 'America/New_York')).toThrow(/does not exist/);
});

it('submits configurable per-session branding fields without hardcoding across unrelated classes and omits student copy-link controls', async () => {
  show(<LiveClassesClient />);
  fireEvent.click(screen.getByRole('button', { name: /Schedule Live Class/ }));
  change('Session Title', 'Heal Daily');
  change('Coach Subtitle / Display (Optional)', 'Coach Dr.Venktesh – Spiritual Angel Healer');
  change('Joining Time Notice (Optional)', 'Must join at 5');
  change('Description & Preparation Notes', 'Daily evening spiritual alignment.');
  change('Date', '2027-01-16');
  fireEvent.submit(screen.getByLabelText('Session Title').closest('form')!);
  await waitFor(() => {
    const postCall = request.mock.calls.find(([path, opts]) => path === '/api/admin/live-sessions' && opts?.method === 'POST');
    expect(postCall).toBeTruthy();
    expect(postCall![1].body).toMatchObject({
      title: 'Heal Daily',
      coachSubtitle: 'Coach Dr.Venktesh – Spiritual Angel Healer',
      joiningNote: 'Must join at 5',
    });
  });
  expect(screen.queryByText('Copy Student Join Link')).not.toBeInTheDocument();
  expect(screen.queryByText('Copy Join URL')).not.toBeInTheDocument();
});
