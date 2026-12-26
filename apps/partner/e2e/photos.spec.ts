import { expect, test, type Locator, type Page } from '@playwright/test';

/** The sample people of `@gog/data` (docs/spec/iteration-2/08-sample-data.md). None is a real number. */
const OPERATOR = '99999 00009';
const OWNER = '99999 00002';
const CODE = '123456';

/** The sample draft, which has no photos. */
const CAFE = 'Level Up Lounge';
/** A cafe of the sample owner. */
const OWNED_CAFE = 'Pixel Den';

// The founder does all of this on a phone, standing in the cafe.
test.use({ viewport: { width: 360, height: 800 } });

async function signIn(page: Page, phone: string) {
  await page.getByLabel('Mobile number').fill(phone);
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel(/code/i).fill(CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'My cafes' })).toBeVisible();
}

async function openPhotos(page: Page) {
  await page
    .getByRole('navigation', { name: 'This cafe' })
    .getByRole('link', { name: 'Listing' })
    .click();
  await page.getByRole('link', { name: 'Add or change photos' }).click();
  await expect(page.getByRole('heading', { name: 'Photos', level: 1 })).toBeVisible();
}

/** A picture in one colour, as large as a phone's camera takes them. */
async function photo(page: Page, name: string, colour: string) {
  const base64 = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = 4000;
    canvas.height = 3000;
    const context = canvas.getContext('2d');
    if (context === null) {
      throw new Error('No canvas');
    }
    context.fillStyle = fill;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
  }, colour);
  return { name, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

async function pick(page: Page, button: string, files: Awaited<ReturnType<typeof photo>>[]) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(files);
}

async function expectOrder(photos: Locator, names: string[]) {
  await expect(photos).toHaveCount(names.length);
  for (const [index, name] of names.entries()) {
    await expect(photos.nth(index).getByRole('img', { name })).toBeVisible();
  }
}

/** M6 on sample data (docs/spec/iteration-2/01-scope.md): resizes, previews and orders photos. */
test('the operator puts photos on a listing', async ({ page }) => {
  await page.goto('/sign-in');
  await signIn(page, OPERATOR);
  await page.getByRole('link', { name: CAFE }).click();
  await openPhotos(page);

  const listed = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'On the listing' }) })
    .getByRole('listitem');

  await test.step('makes them smaller and shows them before they go up', async () => {
    await pick(page, 'Take a photo', [await photo(page, 'pcs.jpg', '#224488')]);
    await pick(page, 'Choose photos', [
      await photo(page, 'counter.jpg', '#884422'),
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a photo') },
    ]);
    await expect(page.getByText('This browser can’t open notes.txt.')).toBeVisible();
    const preview = page.getByRole('img', { name: 'Photo 1' });
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(1600);
    await page.getByLabel('What it shows').nth(0).fill('Ten PCs');
    await page.getByLabel('What it shows').nth(1).fill('The counter');
    await expect(listed).toHaveCount(0);
  });

  await test.step('uploads them in that order', async () => {
    await page.getByRole('button', { name: 'Upload 2 photos' }).click();
    await expect(page.getByText('Added 2 photos.')).toBeVisible();
    await expectOrder(listed, ['Ten PCs', 'The counter']);
    await expect(listed.nth(0).getByText('Cover', { exact: true })).toBeVisible();
  });

  await test.step('orders them, and keeps the keyboard where it was', async () => {
    const down = page.getByRole('button', { name: 'Move down: photo 1' });
    await down.focus();
    await down.press('Enter');
    await expectOrder(listed, ['The counter', 'Ten PCs']);
    await expect(page.getByRole('button', { name: 'Move down: photo 2' })).toBeFocused();
  });

  await test.step('shows the cover in the preview', async () => {
    await page
      .getByRole('navigation', { name: 'This cafe' })
      .getByRole('link', { name: 'Preview' })
      .click();
    const listing = page.getByRole('region', { name: 'The listing as players see it' });
    await expect(listing.getByRole('img').first()).toHaveAccessibleName('The counter');
    await page.goBack();
  });

  await test.step('removes one', async () => {
    await page.getByRole('button', { name: 'Remove: photo 1' }).click();
    await page
      .getByRole('group', { name: 'Remove this photo? This can’t be undone.' })
      .getByRole('button', { name: 'Remove' })
      .click();
    await expect(page.getByText('Removed.')).toBeVisible();
    await expectOrder(listed, ['Ten PCs']);
  });

  await test.step('fits the phone', async () => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'pixels past the right edge').toBe(0);
  });
});

test('an owner is not offered the photos, and the page turns them away', async ({ page }) => {
  const nav = page.getByRole('navigation', { name: 'This cafe' });
  await page.goto('/sign-in');
  await signIn(page, OPERATOR);
  await page.getByRole('link', { name: OWNED_CAFE }).click();
  await openPhotos(page);
  await nav.getByRole('link', { name: 'Team' }).click();
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, OWNER);

  // Back to where the operator was: a reload would start the sample world, and the sign-in, again.
  await page.goBack();
  await expect(
    page.getByRole('heading', { name: 'Only the founder can change photos' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Go to the listing' }).click();
  await expect(page.getByRole('heading', { name: 'Listing', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add or change photos' })).toHaveCount(0);
});
