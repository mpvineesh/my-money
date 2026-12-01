import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchNavProviderData } from '../server/navProxy.js';

test('NAV proxy accepts only fixed scheme-list or numeric scheme paths', async () => {
  await assert.rejects(() => fetchNavProviderData('https://example.com'), /Invalid mutual fund NAV request/);
  await assert.rejects(() => fetchNavProviderData('../119788'), /Invalid mutual fund NAV request/);
});

test('NAV proxy requests provider history using a validated scheme code', async () => {
  let requestedUrl = '';
  const payload = { data: [{ date: '30-11-2026', nav: '37.81380' }] };
  const result = await fetchNavProviderData('119788', async (url) => {
    requestedUrl = url;
    return { ok: true, json: async () => payload };
  });

  assert.equal(requestedUrl, 'https://api.mfapi.in/mf/119788');
  assert.equal(result, payload);
});

test('NAV proxy rejects invalid provider responses', async () => {
  await assert.rejects(
    () => fetchNavProviderData('119788/latest', async () => ({ ok: true, json: async () => ({ data: 'invalid' }) })),
    /invalid NAV data/,
  );
  await assert.rejects(
    () => fetchNavProviderData('schemes', async () => ({ ok: true, json: async () => ({}) })),
    /invalid scheme list/,
  );
});
