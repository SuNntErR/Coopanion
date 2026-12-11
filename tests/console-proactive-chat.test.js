// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_PROACTIVE_FREQUENCY, PROACTIVE_TIMING } from 'cortico-world-desktop-pet/proactive-chat';
import { Lifecycle } from '../console/base/lifecycle.ts';
import { createConsoleUi } from '../console/base/ui/index.ts';
import { petPage } from '../console/features/pet/index.ts';
import { S } from '../console/features/pet/strings.ts';

const enabledKey = 'companion.proactiveChat', frequencyKey = 'companion.proactiveChatFrequency';
let values, rejectWrite, life;
beforeEach(() => {
  values = { [enabledKey]: false, [frequencyKey]: DEFAULT_PROACTIVE_FREQUENCY };
  rejectWrite = false;
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', async (path, init) => {
    if (path !== '/api/config') return Response.json({});
    if (init.method === 'GET') return Response.json({ groups: [{ group: { id: 'companion' }, values }] });
    const body = JSON.parse(init.body);
    if (rejectWrite || body.group !== 'companion') return Response.json({ error: 'write failed' }, { status: 400 });
    Object.assign(values, body.values);
    return Response.json({ result: 'saved' });
  });
});
afterEach(() => { life?.dispose(); document.body.replaceChildren(); vi.unstubAllGlobals(); });

async function mount() {
  life?.dispose();
  life = new Lifecycle((err) => { throw err; });
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const ui = createConsoleUi({ doc: document, overlayHost: document.body, signal: life.signal, memo: { get: (_, fallback) => fallback, set() {} } });
  await petPage.mount({ root, ui, signal: life.signal, lifecycle: life, capabilities: {}, router: { navigate() {} }, onError(err) { throw err; } });
  const select = root.querySelector(`select[aria-label="${S.proactiveFrequency}"]`);
  const toggle = [...root.querySelectorAll('label')].find((el) => el.textContent === S.proactiveChat).querySelector('input');
  const choose = (value) => { select.value = value; select.dispatchEvent(new Event('change')); };
  return { select, row: select.closest('.companion-row'), toggle, choose };
}

it('remembers the frequency when proactive chat is turned off and back on', async () => {
  const { row, toggle, choose } = await mount();
  expect(row.hidden).toBe(true);
  toggle.click();
  expect(row.hidden).toBe(false);
  choose('high');
  await vi.waitFor(() => expect(values[frequencyKey]).toBe('high'));
  const { quietMinutes, cooldownMinutes } = PROACTIVE_TIMING.high;
  expect(row.textContent).toContain(S.proactiveTiming(quietMinutes, cooldownMinutes));
  toggle.click();
  await vi.waitFor(() => expect(values[enabledKey]).toBe(false));
  const reopened = await mount();
  expect(reopened.row.hidden).toBe(true);
  reopened.toggle.click();
  expect(reopened.select.value).toBe('high');
  expect(reopened.row.hidden).toBe(false);
});

it('restores the saved frequency and timing hint when a write fails', async () => {
  values[enabledKey] = true;
  const { select, row, choose } = await mount();
  rejectWrite = true;
  choose('low');
  await vi.waitFor(() => expect(select.value).toBe(DEFAULT_PROACTIVE_FREQUENCY));
  expect(select.disabled).toBe(false);
  const { quietMinutes, cooldownMinutes } = PROACTIVE_TIMING[DEFAULT_PROACTIVE_FREQUENCY];
  expect(row.textContent).toContain(S.proactiveTiming(quietMinutes, cooldownMinutes));
});
