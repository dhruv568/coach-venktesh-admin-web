import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/api/client';
afterEach(() => vi.unstubAllGlobals());
it('preserves safe backend messages and request IDs for support', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Category not found', requestId: 'req-41' }), { status: 404 })));
  await expect(apiRequest('/api/admin/courses')).rejects.toThrow('Category not found (Request ID: req-41)');
});
