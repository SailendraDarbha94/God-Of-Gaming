import { expect, test } from '@playwright/test';

/** The sample staff member of Pixel Den (docs/spec/iteration-2/08-sample-data.md); not a real number. */
const STAFF = '99999 00003';
const CODE = '123456';

/** The sample booking nobody at the cafe has seen. */
const BOOKING_CODE = '910001';

/**
 * The acceptance of M3 and M5 (docs/spec/iteration-2/01-scope.md), with M4's walk-in between them. The
 * clock is a Saturday evening, so the sample bookings, which are placed around it, fall on the day the
 * cafe is open whenever this runs.
 */
test('staff take a booking from the alert to the end of the visit, and block a walk-in', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-26T19:10:00+05:30') });
  await page.goto('/sign-in');

  await test.step('signing in leads to the board of their one cafe', async () => {
    await page.getByLabel('Mobile number').fill(STAFF);
    await page.getByRole('button', { name: 'Send code' }).click();
    await page.getByLabel(/code/i).fill(CODE);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Board', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pixel Den. Switch cafe' })).toBeVisible();
  });

  const banner = page.getByRole('region', { name: 'New bookings' });

  await test.step('the new booking is in the banner and in the tab, and its station waits for it', async () => {
    await expect(banner).toContainText(
      `New app booking: PS5 Lounge, Sat 7:30 pm, 3 players on 1 station, code ${BOOKING_CODE}`,
    );
    await expect(page).toHaveTitle(/\(1\) New booking · Pixel Den$/);
    const station = page.getByRole('listitem').filter({ hasText: 'PS5-01' });
    await expect(station.first()).toContainText('Free');
    await expect(station.first()).toContainText(`Next: 7:30 pm, ${BOOKING_CODE}`);
  });

  await test.step('Seen takes it out of both', async () => {
    await banner.getByRole('button', { name: 'Seen' }).click();
    await expect(banner.getByRole('listitem')).toHaveCount(0);
    await expect(page).toHaveTitle(/Board · Pixel Den$/);
  });

  const search = page.getByLabel('Find a booking by its code');
  const results = page.getByRole('region', { name: 'Bookings with this code' });

  await test.step('its code finds it', async () => {
    await search.fill(BOOKING_CODE.slice(0, 3));
    await expect(results).toHaveCount(0);
    await search.fill(BOOKING_CODE);
    await expect(results.getByRole('listitem')).toHaveCount(1);
    await expect(results).toContainText('Sat, 26 Dec, 7:30 pm to 9:30 pm');
    await expect(results).toContainText('₹750 at the listed rate');
    await search.clear();
  });

  await test.step('a walk-in takes two taps', async () => {
    const station = page.getByRole('listitem').filter({ hasText: 'PS5-02' }).first();
    await expect(station).toContainText('Free');
    await station.getByRole('button', { name: 'Walk-in' }).click();
    await page
      .getByRole('dialog', { name: 'Walk-in on PS5-02' })
      .getByRole('button', { name: '1 h' })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(station).toContainText('In use until 8:10 pm, Walk-in');
    await expect(station.getByRole('button', { name: 'Walk-in' })).toHaveCount(0);
  });

  const visit = results.getByRole('listitem');
  const waitedFor = page.getByRole('listitem').filter({ hasText: 'PS5-03' }).first();

  await test.step('the squad is here early: its code finds it, and one tap checks it in', async () => {
    await search.fill(BOOKING_CODE);
    await visit.getByRole('button', { name: 'Check in' }).click();
    await expect(visit).toContainText('Checked in');
    await expect(visit.getByRole('button', { name: 'Check in' })).toHaveCount(0);
  });

  await test.step('it moves to another station, but not to the one with the walk-in', async () => {
    await expect(visit).toContainText('PS5 Lounge · PS5-01');
    await visit.getByRole('button', { name: 'Move' }).click();
    const targets = visit.getByRole('group', { name: 'Move PS5-01 to' });
    await expect(targets.getByRole('button', { name: 'PS5-02' })).toBeDisabled();
    await targets.getByRole('button', { name: 'PS5-03' }).click();
    await expect(visit).toContainText('PS5 Lounge · PS5-03');
    await search.clear();
    await expect(waitedFor).toContainText(`Next: 7:30 pm, ${BOOKING_CODE}`);
  });

  await test.step('completing it frees the station', async () => {
    await search.fill(BOOKING_CODE);
    await visit.getByRole('button', { name: 'Complete' }).click();
    await expect(visit).toContainText('Complete it now? PS5-03 is free at once.');
    await visit.getByRole('button', { name: 'Complete', exact: true }).click();
    await expect(visit).toContainText('Completed');
    await expect(visit.getByRole('button')).toHaveCount(0);
    await search.clear();
    await expect(waitedFor).toContainText('Free');
    await expect(waitedFor).not.toContainText(BOOKING_CODE);
  });

  await test.step('the tab takes the name of the next page', async () => {
    await page.getByRole('link', { name: 'Listing' }).click();
    await expect(page.getByRole('heading', { name: 'Listing', level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(/^Listing/);
  });

  await test.step('and out', async () => {
    await page.getByRole('button', { name: 'Account' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
