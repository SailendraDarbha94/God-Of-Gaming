import { expect, test, type Page } from '@playwright/test';

/** The sample people of `@gog/data` (docs/spec/iteration-2/08-sample-data.md). None is a real number. */
const OPERATOR = '99999 00009';
const OWNER = '99999 00002';
const CODE = '123456';

const CAFE = 'Checkpoint';

// The founder does all of this on a phone, standing in the cafe.
test.use({ viewport: { width: 360, height: 800 } });

async function signIn(page: Page, phone: string) {
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel(/code/i).fill(CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'My cafes' })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
}

/** Opens one of the cafe's pages and checks that it fits the phone. */
async function openPage(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'This cafe' }).getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expectToFit(page);
}

async function expectToFit(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'pixels past the right edge').toBe(0);
}

/**
 * M2's acceptance (docs/spec/iteration-2/01-scope.md). One test, because the sample world lives in the
 * page: a reload would start it again, so the two people take turns in one tab.
 */
test('a cafe goes from a new draft to listed', async ({ page }) => {
  await page.goto('/sign-in');

  await test.step('the operator starts a draft', async () => {
    await signIn(page, OPERATOR);
    await page.getByRole('link', { name: 'New draft cafe' }).click();
    await page.getByLabel('Cafe name').fill(CAFE);
    await page.getByLabel('Area').selectOption({ label: 'HSR Layout' });
    await page.getByLabel('Address', { exact: true }).fill('27th Main Road, opposite the park');
    await page.getByLabel('Paste a Google Maps link or coordinates').fill('12.9116, 77.6474');
    await expect(page.getByLabel('Latitude')).toHaveValue('12.9116');
    await expect(page.getByLabel('Web address')).toHaveValue('checkpoint-hsr-layout');
    await expectToFit(page);
    await page.getByRole('button', { name: 'Create the draft' }).click();
    await expect(page.getByRole('heading', { name: 'Listing', level: 1 })).toBeVisible();
    await expect(page.getByText('Draft (not public)')).toBeVisible();
  });

  await test.step('sets its week', async () => {
    const hours = page.locator('form').filter({ hasText: 'Copy to all days' });
    await hours.getByRole('group', { name: 'Sunday' }).getByRole('checkbox').check();
    await hours.getByLabel('Sunday, opens').selectOption('10:00');
    await hours.getByLabel('Sunday, closes').selectOption('01:00');
    await hours.getByRole('button', { name: 'Copy to all days: Sunday' }).click();
    await hours.getByRole('button', { name: 'Save' }).click();
    await expect(hours.getByText('Saved.')).toBeVisible();
  });

  await test.step('adds a tier with three stations', async () => {
    await openPage(page, 'Stations');
    await page.getByRole('button', { name: 'Add a tier' }).click();
    await page.getByLabel('Name').fill('Standard PC');
    await page.getByLabel('Price per hour, in rupees').fill('80');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByLabel('Add stations: Standard PC').fill('PC-01 to PC-03');
    await page.getByRole('button', { name: 'Add stations' }).click();
    await expect(page.getByText('Added 3 stations.')).toBeVisible();
    await expect(page.getByText('PC-03', { exact: true })).toBeVisible();
  });

  await test.step('invites the owner', async () => {
    await openPage(page, 'Team');
    await page.getByLabel('Mobile number').fill(OWNER);
    await expect(page.getByLabel('Role')).toHaveValue('owner');
    await page.getByRole('button', { name: 'Invite' }).click();
    await expect(page.getByText(`+91 ${OWNER}`, { exact: true })).toBeVisible();
  });

  await test.step('sees in the preview what is missing, and cannot publish', async () => {
    await openPage(page, 'Preview');
    const listing = page.getByRole('region', { name: 'The listing as players see it' });
    await expect(listing.getByRole('heading', { name: CAFE })).toBeVisible();
    await expect(listing.getByText('Not taking app bookings')).toBeVisible();
    await expect(listing.getByText('PC · 3 stations')).toBeVisible();
    await expect(page.getByText("An owner's acceptance of the partner terms.")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0);
    await signOut(page);
  });

  await test.step('the owner joins, looks at the preview and accepts the terms', async () => {
    await signIn(page, OWNER);
    await page.getByRole('link', { name: CAFE }).click();
    await openPage(page, 'Preview');
    await expect(page.getByRole('link', { name: 'Read the partner terms' })).toHaveAttribute(
      'href',
      '/terms',
    );
    await page.getByLabel('I have checked this listing and I accept the partner terms').check();
    await page.getByRole('button', { name: 'Accept the terms' }).click();
    await expect(page.getByText(/^An owner accepted version .+ on /)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0);
    await signOut(page);
  });

  await test.step('the operator publishes', async () => {
    await signIn(page, OPERATOR);
    await page.getByRole('link', { name: CAFE }).click();
    await openPage(page, 'Preview');
    await page.getByRole('button', { name: 'Publish' }).click();
    await page
      .getByRole('group', { name: `Publish ${CAFE}?` })
      .getByRole('button', { name: 'Publish' })
      .click();
    await expect(page.getByRole('button', { name: 'Hide this cafe' })).toBeVisible();
  });

  await test.step('and the cafe is listed, with app bookings off', async () => {
    await page.getByRole('button', { name: `${CAFE}. Switch cafe` }).click();
    await page.getByRole('link', { name: 'All my cafes' }).click();
    const card = page.getByRole('link', { name: CAFE });
    await expect(card).toContainText('Listed');
    await expect(card).toContainText('App bookings: Off');
  });
});
