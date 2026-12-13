import type { Page } from '@playwright/test';
import { E2E_PORT } from './e2e.constants.js';
import { expect, test } from './fixtures.js';

async function openRecord(page: Page, resource: string, name: string, action: 'show' | 'edit') {
  const filter = { events: 'name', sessions: 'title' }[resource] ?? 'full_name';
  await page.goto(`/admin/resources/${resource}?filters.${filter}=${encodeURIComponent(name)}`);
  await page.getByRole('cell', { name }).first().click();
  await expect(page).toHaveURL(/records\/[0-9a-f-]+\/show/);

  if (action === 'edit') {
    await page.goto(page.url().replace('/show', '/edit'));
  }
}

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpx/wAAAABJRU5ErkJggg==',
  'base64',
);

test('creates and edits sessions inline on the event page', async ({ asAdmin: page }) => {
  await openRecord(page, 'events', 'Live Conference', 'edit');
  const rows = page.getByTestId('session-row');
  await expect(rows).toHaveCount(1);

  await page.getByRole('button', { name: 'Add session' }).click();
  const added = rows.nth(1);
  await added.getByLabel('Title').fill('Hands-on workshop');
  await added.getByLabel('Capacity').fill('25');
  await added.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Session saved')).toBeVisible();
  await expect(page.getByText('Sessions (2)')).toBeVisible();

  const saved = rows.filter({ has: page.locator('input[value="Hands-on workshop"]') });
  await saved.getByLabel('Capacity').fill('0');
  await saved.getByRole('button', { name: 'Save' }).click();
  await expect(saved.getByText('must be greater than zero')).toBeVisible();
});

test('keeps the description when a session is saved inline', async ({ asAdmin: page }) => {
  await openRecord(page, 'events', 'Editor Sandbox', 'edit');
  const morning = page.getByTestId('session-row').nth(0);
  await morning.getByLabel('Capacity').fill('11');
  await morning.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Session saved')).toBeVisible();

  await openRecord(page, 'sessions', 'Morning', 'show');
  await expect(page.getByText('Bring a laptop.')).toBeVisible();
});

test('keeps unsaved edits when another row is saved', async ({ asAdmin: page }) => {
  await openRecord(page, 'events', 'Editor Sandbox', 'edit');
  const rows = page.getByTestId('session-row');
  await rows.nth(0).getByLabel('Title').fill('Not saved yet');
  await rows.nth(1).getByLabel('Capacity').fill('12');
  await rows.nth(1).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Session saved')).toBeVisible();
  // The reload has finished once the button is usable again.
  await expect(rows.nth(1).getByRole('button', { name: 'Save' })).toBeEnabled();

  await expect(rows.nth(0).getByLabel('Title')).toHaveValue('Not saved yet');
});

test('keeps a row locked while it and another row are saving', async ({ asAdmin: page }) => {
  const held: (() => void)[] = [];
  await page.route('**/api/resources/sessions/actions/new', async (route) => {
    await new Promise<void>((release) => held.push(release));
    await route.continue();
  });
  await openRecord(page, 'events', 'Editor Sandbox', 'edit');
  const rows = page.getByTestId('session-row');
  await expect(rows).toHaveCount(2);

  for (const [index, title] of [
    [2, 'First added'],
    [3, 'Second added'],
  ] as const) {
    await page.getByRole('button', { name: 'Add session' }).click();
    await rows.nth(index).getByLabel('Title').fill(title);
  }

  const first = rows.nth(2).getByRole('button', { name: 'Create' });
  await first.click();
  await rows.nth(3).getByRole('button', { name: 'Create' }).click();
  await expect.poll(() => held.length).toBe(2);
  await expect(first).toBeDisabled();

  for (const release of held) {
    release();
  }

  await expect(page.getByText('Sessions (4)')).toBeVisible();
});

test('loads each panel once instead of refetching forever', async ({ asAdmin: page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());

    if (url.pathname.startsWith('/admin/api/')) {
      requests.push(url.pathname);
    }
  });

  await openRecord(page, 'events', 'Live Conference', 'edit');
  await expect(page.getByTestId('session-row').first()).toBeVisible();
  await openRecord(page, 'attendees', 'Grace Hopper', 'show');
  await page.goto('/admin');
  await page.waitForTimeout(1_500);

  const repeats = (part: string) => requests.filter((path) => path.includes(part)).length;
  // Once on the view page and once on the edit page.
  expect(repeats('/sessions')).toBeLessThanOrEqual(2);
  expect(repeats('/registrations/actions/list')).toBeLessThanOrEqual(1);
  expect(repeats('/api/dashboard')).toBeLessThanOrEqual(2);
});

test('uploads, previews and removes a banner', async ({ asAdmin: page }) => {
  await openRecord(page, 'events', 'Live Conference', 'edit');
  await page
    .getByLabel(/Upload banner/)
    .setInputFiles({ name: 'banner.png', mimeType: 'image/png', buffer: PNG_1X1 });
  await expect(page.getByText('Banner updated')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Event banner' })).toHaveJSProperty('naturalWidth', 1);

  await page.getByRole('button', { name: 'Remove banner' }).click();
  await expect(page.getByText('No banner.')).toBeVisible();
});

test('publishes selected drafts in bulk', async ({ asAdmin: page }) => {
  await page.goto('/admin/resources/events?filters.status=draft');
  await expect(page.getByRole('cell', { name: 'Draft Beta' })).toBeVisible();
  const boxes = page.locator('tbody tr input[type="checkbox"], tbody tr [role="checkbox"]');
  await boxes.nth(0).click({ force: true });
  await boxes.nth(1).click({ force: true });
  await page.getByText('Publish selected').click();
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Published 2 of 2.')).toBeVisible();
});

test('registers an attendee from their page and shows the history', async ({ asStaff: page }) => {
  await openRecord(page, 'attendees', 'Grace Hopper', 'show');
  await expect(page.getByText('Registration history (0)')).toBeVisible();

  await page.getByText('Register for session').click();
  await page.getByRole('combobox').fill('Live');
  await page.getByText(/Live Conference keynote \(/).click();
  await page.getByRole('button', { name: 'Register', exact: true }).click();

  await expect(page.getByText('Registration history (1)')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Live Conference keynote' })).toBeVisible();
});

test('tags sessions and events in their dropdowns and lists', async ({ asAdmin: page }) => {
  await page.goto('/admin/resources/registrations/actions/new');
  await page.getByRole('combobox').first().fill('Draft Alpha');
  await expect(
    page.getByRole('option', { name: /Open, 10 left\s*Draft Alpha keynote/ }),
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/session-dropdown.png' });

  await page.goto('/admin/resources/events');
  await expect(page.getByRole('cell', { name: 'published', exact: true }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/event-list.png' });
});

test('shows staff a visibly restricted admin', async ({ asStaff: page }) => {
  await expect(page.getByText('Events and sessions are read-only.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);

  await openRecord(page, 'events', 'Live Conference', 'show');
  await expect(page.getByTestId('session-row').first().getByLabel('Title')).toBeDisabled();

  for (const forbidden of ['Edit', 'Delete', 'Cancel event']) {
    await expect(page.getByRole('link', { name: forbidden })).toHaveCount(0);
  }

  await expect(page.getByRole('button', { name: 'Add session' })).toHaveCount(0);

  await page.goto('/admin/resources/users/actions/list');
  await expect(page.getByRole('heading', { name: /permission/ })).toBeVisible();
});

test('explains that the assistant is not configured', async ({ asAdmin: page }) => {
  await openRecord(page, 'events', 'Live Conference', 'edit');
  await page.getByRole('button', { name: 'Ask the AI assistant' }).click();
  await page.getByPlaceholder('What does capacity mean?').fill('What is a banner?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page.getByText('The assistant is not configured.')).toBeVisible();
  await page.screenshot({ path: 'test-results/assistant.png' });
});

test('signs out from the menu', async ({ asAdmin: page }) => {
  await page.getByText('admin@example.test', { exact: true }).click();
  await page.getByText('Log out').click();
  await expect(page).toHaveURL(`http://localhost:${E2E_PORT}/admin/login`);
});
