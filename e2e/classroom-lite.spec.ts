import { expect, test } from '@playwright/test';
import axe from 'axe-core';
import { readFile } from 'node:fs/promises';
import { phpApiBase } from './php-api-fixture';
import { axeSource } from './axe';

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sparowtype.opening-animation.enabled', 'false'));
});
test('a class on this device: add, correct and remove a learner, and nothing goes without a question', async ({ page }) => {
  await page.goto('/classroom');
  await page.getByLabel('Name of the class', { exact: true }).fill('Evening practice');
  await page.getByRole('button', { name: 'Create class', exact: true }).click();
  const room = page.getByRole('region', { name: 'Class Evening practice', exact: true });
  const add = async (name: string) => {
    await room.getByLabel('Name or nickname, no email address', { exact: true }).fill(name);
    await room.getByRole('button', { name: 'Add learner', exact: true }).click();
  };
  await room.getByText('Add numbers by hand', { exact: true }).click();
  await add('Learner-01');
  await expect(room.getByText('1 learner ·')).toBeVisible();
  await add('learner-01');
  await expect(room.getByRole('alert')).toContainText('already in the list');
  await add('Learner-02');
  await room.getByRole('button', { name: 'Edit: Learner-01', exact: true }).click();
  await room.getByLabel('Letters right', { exact: true }).fill('50');
  await room.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(room.getByRole('row', { name: /Learner-01/ })).toContainText('50.0%');
  page.once('dialog', dialog => void dialog.accept());
  await room.getByRole('button', { name: 'Remove: Learner-02', exact: true }).click();
  await expect(room.getByRole('rowheader', { name: 'Learner-02', exact: true })).toHaveCount(0);
  const pending = page.waitForEvent('download');
  await room.getByRole('button', { name: 'Save class file', exact: true }).click();
  const text = await readFile((await (await pending).path())!, 'utf8');
  expect(JSON.parse(text).members).toHaveLength(1);
  expect(JSON.parse(text).members[0]).toMatchObject({ alias: 'Learner-01', verification: 'manual-unverified' });
  let asked = '';
  page.once('dialog', dialog => { asked = dialog.message(); void dialog.dismiss(); });
  await room.getByRole('button', { name: 'Delete class', exact: true }).click();
  expect(asked).toContain('1 learner');
  await expect(room).toBeVisible();
  page.once('dialog', dialog => void dialog.accept());
  await room.getByRole('button', { name: 'Delete class', exact: true }).click();
  await expect(room).toHaveCount(0);
});
test('two learners share one computer, a third sends a code, and nothing mixes', async ({ page, context, browserName }) => {
  // Only Chromium knows these names. Elsewhere copying may fail, and the link is read from its box anyway.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/classroom');
  await page.getByLabel('Name of the class', { exact: true }).fill('Evening practice');
  await page.getByRole('button', { name: 'Create class', exact: true }).click();
  const room = page.getByRole('region', { name: 'Class Evening practice', exact: true });
  await expect(room.getByRole('button', { name: 'Save class file', exact: true })).toBeDisabled();
  await room.getByText('Add work', { exact: true }).first().click();
  await room.getByLabel('Name of the work').fill('English test');
  await room.getByRole('combobox', { name: 'Language' }).selectOption('en');
  await room.getByLabel('Minutes', { exact: true }).fill('1');
  await room.getByLabel('Your own passage (optional)').fill('calm steady hands');
  await room.getByRole('button', { name: 'Add work', exact: true }).click();
  // Work alone is worth a copy too.
  await expect(room.getByRole('button', { name: 'Save class file', exact: true })).toBeEnabled();
  await room.getByLabel('Names of the learners, one in each line').fill('Asha\nRavi');
  await room.getByRole('button', { name: 'Add names', exact: true }).click();
  await expect(room.getByRole('rowheader')).toHaveCount(2);
  await room.getByText('Add work', { exact: true }).first().click();
  await room.getByLabel('Name of the work').fill('हिंदी टेस्ट');
  await room.getByRole('combobox', { name: 'Language' }).selectOption('hi');
  await room.getByRole('combobox', { name: 'Keyboard' }).selectOption('inscript-hindi');
  await room.getByLabel('Your own passage (optional)').fill('कमल');
  await room.getByRole('button', { name: 'Add work', exact: true }).click();
  await room.getByRole('button', { name: 'Copy link: English test', exact: true }).click();
  const link = await room.getByRole('textbox', { name: 'Link for English test' }).inputValue();

  await page.clock.install();
  await room.getByRole('button', { name: 'Let learners type here', exact: true }).click();
  await page.getByRole('button', { name: 'Asha', exact: true }).click();
  await page.getByRole('button', { name: 'Start: English test', exact: true }).click();
  await page.getByRole('textbox', { name: 'Typing input', exact: true }).pressSequentially('calm steady hands ');
  await expect(page.getByRole('button', { name: /pause/iu })).toHaveCount(0);
  await page.clock.fastForward(61_000);
  await expect(page.getByText('Your result is in the class.')).toBeVisible();
  await page.getByRole('button', { name: 'Done, next learner', exact: true }).click();
  await expect(page.getByText('Asha', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Ravi', exact: true }).click();
  await expect(page.getByText(/done 1 time/u)).toHaveCount(0);
  await page.getByRole('button', { name: 'Start: हिंदी टेस्ट', exact: true }).click();
  await expect(page.locator('.hx-console-bar')).toContainText('Ravi');
  for (const key of ['k', 'c', 'n', 'Space']) await page.keyboard.press(key);
  await page.clock.fastForward(20_000);
  await page.getByRole('button', { name: 'Submit', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button').last().click();
  await expect(page.getByText('100.0%')).toBeVisible();
  // A reload in the lab stays with the learners.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Who is typing?' })).toBeVisible();

  // The third learner has another computer.
  const other = await context.browser()!.newContext({ serviceWorkers: 'block' });
  const home = await other.newPage();
  await home.addInitScript(() => localStorage.setItem('sparowtype.opening-animation.enabled', 'false'));
  const asked: string[] = [];
  home.on('request', (request) => { if (/work=|SPT1/u.test(request.url() + (request.postData() ?? ''))) asked.push(request.url()); });
  await home.clock.install();
  await home.goto(link);
  await home.getByLabel('Your name, as in the class').fill('Meena');
  await home.getByRole('button', { name: 'Start', exact: true }).click();
  await home.getByRole('textbox', { name: 'Typing input', exact: true }).pressSequentially('calm ');
  await home.clock.fastForward(61_000);
  const code = await home.getByRole('textbox', { name: 'Send this code to your teacher' }).inputValue();
  expect(await home.evaluate(() => Object.keys(localStorage).filter((key) => /class/u.test(key)))).toEqual([]);
  expect(asked).toEqual([]);
  await other.close();

  await page.getByRole('button', { name: 'Teacher’s page', exact: true }).click();
  await room.getByText('Add results that learners sent', { exact: true }).click();
  await room.getByLabel('Paste the codes, or the whole chat with them').fill(`Meena: ${code} thank you`);
  await room.getByRole('button', { name: 'Add results', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 result added. New in the list: Meena.' })).toBeVisible();
  const best = room.getByRole('region', { name: 'Best results of Evening practice' });
  for (const [name, accuracy] of [['Asha', '100.0%'], ['Ravi', '100.0%'], ['Meena', '100.0%']]) await expect(best.getByRole('row', { name: new RegExp(name) })).toContainText(accuracy);
  await expect(best.getByRole('row', { name: /Asha/ }).getByRole('cell').first()).toHaveText('1');
  // The history of the person who owns this computer stays empty.
  await page.goto('/stats');
  await expect(page.getByText('English test')).toHaveCount(0);
  expect(await page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name))).not.toContain('sparowtype-hindi');
});
test('classroom ready view has a full accessible label/role surface', async ({ page }) => {
  await page.goto('/classroom');
  await expect(page.getByRole('heading', { name: 'Typing class', exact: true })).toBeVisible();
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => (window as typeof window & { axe: typeof axe }).axe.run(document).then(result => result.violations));
  expect(violations).toEqual([]);
});
test('explicit teacher refresh fetches new aggregates while preserving the join code and active student input', async ({ page, baseURL }) => {
  const metadata = await page.request.get(new URL('deployment.json', baseURL!).href);
  const deployment = await metadata.json() as { frontendOnly: boolean };
  test.skip(deployment.frontendOnly, 'Server-only teacher controls are explicitly unavailable in frontend-only builds.');
  const api = phpApiBase(baseURL!), owner = 'a1111111-1111-4111-8111-111111111111';
  const classId = 'b2222222-2222-4222-8222-222222222222', memberId = 'c3333333-3333-4333-8333-333333333333';
  const privateCode = '1111-2222-3333-4444-5555-6666-7777-8888';
  const room = { id: classId, title: 'Evening server practice', createdAt: '2026-10-21T00:00:00Z', members: [] as Array<{ id: string; alias: string; sessions: number; activeMs: number; insertionAttempts: number; correctAttempts: number; bestWpm: number; verification: string }> };
  let classes: typeof room[] = [], reads = 0, releaseRefresh!: () => void;
  const refreshGate = new Promise<void>(resolve => { releaseRefresh = resolve; });
  await page.route(`${api.href}**`, async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname.slice(api.pathname.length - 1);
    if (path === '/auth/session') { await route.fulfill({ json: { user: { id: owner, handle: 'classroom_teacher', email: 'teacher@fixture.invalid', created_at: '2026-10-21T00:00:00Z' }, csrfToken: 'classroom-refresh-fixture' } }); return; }
    if (path === '/classroom' && request.method() === 'GET') { reads++; expect(url.searchParams.get('expectedOwner')).toBe(owner); if (reads > 1) await refreshGate; await route.fulfill({ json: { ownerId: owner, classes } }); return; }
    if (path === '/classroom/create') { expect(request.postDataJSON().expectedOwner).toBe(owner); classes = [room]; await route.fulfill({ json: { ownerId: owner, class: room, privateCode } }); return; }
    if (path === '/classroom/student/join') {
      await route.fulfill({ json: { student: { classId, classTitle: room.title, memberId, alias: 'Teacher Pupil', configuration: { clientSessionId: 'd4444444-4444-4444-8444-444444444444', ownerScope: memberId, initialTarget: 'calm steady hands', mode: 'custom', scoringPolicy: 'prose', correctionPolicy: 'correct-words-locked', language: 'en', keyboardLayout: 'qwerty', inputMethod: 'keyboard', privacy: 'public-corpus', settings: { review: true } } }, privacy: 'The teacher sees shared aggregates only.' } }); return;
    }
    await route.fulfill({ json: path === '/preferences' ? { preferences: {}, version: 0 } : path === '/data/version' ? { ownerId: owner, version: 0 } : path.startsWith('/sessions') ? { ownerId: owner, sessions: [], learningEvidence: [], version: 0, hasMore: false } : {} });
  });
  await page.clock.install();
  await page.goto('/classroom'); await page.getByRole('button', { name: 'Online class', exact: true }).click();
  await expect.poll(() => reads).toBe(1);
  await page.getByLabel('Name of the class', { exact: true }).fill(room.title);
  await page.getByRole('button', { name: 'Create class', exact: true }).click();
  await expect(page.getByRole('region', { name: 'New class code', exact: true }).locator('code')).toHaveText(privateCode);
  await page.getByRole('textbox', { name: 'Class code', exact: true }).fill(privateCode);
  await page.getByLabel('Your nickname', { exact: true }).fill('Teacher Pupil');
  await page.getByRole('button', { name: 'Join the class', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Typing input', exact: true }); await input.pressSequentially('ca');
  room.members = [{ id: 'e5555555-5555-4555-8555-555555555555', alias: 'New report pupil', sessions: 2, activeMs: 120000, insertionAttempts: 100, correctAttempts: 99, bestWpm: 42, verification: 'replay-checked-not-human-verified' }];
  await page.clock.fastForward(60000);
  expect(reads).toBe(1); await expect(page.getByRole('rowheader', { name: 'New report pupil', exact: true })).toHaveCount(0);
  const refresh = page.getByRole('button', { name: 'Refresh progress', exact: true });
  try {
    await refresh.click(); await expect.poll(() => reads).toBe(2); await expect(refresh).toBeDisabled(); await expect(input).toHaveValue('ca');
    releaseRefresh(); await expect(page.getByRole('rowheader', { name: 'New report pupil', exact: true })).toBeVisible(); await expect(refresh).toBeEnabled();
    await expect(page.getByRole('region', { name: 'New class code', exact: true }).locator('code')).toHaveText(privateCode);
    await expect(input).toHaveValue('ca'); expect(reads).toBe(2);
    await expect(page.getByRole('status').filter({ hasText: 'Progress is up to date.' })).toBeVisible();
  } finally { releaseRefresh(); }
});
test('a slow initial teacher read cannot overwrite a newer explicit progress refresh', async ({ page, baseURL }) => {
  const metadata = await page.request.get(new URL('deployment.json', baseURL!).href);
  test.skip((await metadata.json() as { frontendOnly: boolean }).frontendOnly, 'Server controls are unavailable in frontend-only builds.');
  const api = phpApiBase(baseURL!), owner = 'a1111111-1111-4111-8111-111111111111';
  let reads = 0, releaseInitial!: () => void;
  const initialGate = new Promise<void>(resolve => { releaseInitial = resolve; });
  const old = [{ id: 'old', title: 'Earlier snapshot', createdAt: '2026-10-21T00:00:00Z', members: [] }];
  const latest = [{ id: 'current', title: 'Latest shared progress', createdAt: '2026-10-21T00:00:00Z', members: [] }];
  await page.route(`${api.href}**`, async route => {
    const path = new URL(route.request().url()).pathname.slice(api.pathname.length - 1);
    if (path === '/auth/session') { await route.fulfill({ json: { user: { id: owner, handle: 'classroom_teacher', email: 'teacher@fixture.invalid', created_at: '2026-10-21T00:00:00Z' }, csrfToken: 'classroom-order-fixture' } }); return; }
    if (path === '/classroom') { const current = ++reads; if (current === 1) await initialGate; await route.fulfill({ json: { ownerId: owner, classes: current === 1 ? old : latest } }); return; }
    await route.fulfill({ json: path === '/preferences' ? { preferences: {}, version: 0 } : path === '/data/version' ? { ownerId: owner, version: 0 } : path.startsWith('/sessions') ? { ownerId: owner, sessions: [], learningEvidence: [], version: 0, hasMore: false } : {} });
  });
  try {
    await page.goto('/classroom'); await page.getByRole('button', { name: 'Online class', exact: true }).click(); await expect.poll(() => reads).toBe(1);
    await page.getByRole('button', { name: 'Refresh progress', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Latest shared progress', exact: true })).toBeVisible();
    const initialResponse = page.waitForResponse(response => response.url().startsWith(`${api.href}classroom?`));
    releaseInitial(); await initialResponse;
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await expect(page.getByRole('heading', { name: 'Latest shared progress', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Earlier snapshot', exact: true })).toHaveCount(0); expect(reads).toBe(2);
  } finally { releaseInitial(); }
});
