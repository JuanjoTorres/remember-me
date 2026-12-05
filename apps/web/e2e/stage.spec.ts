import { type BrowserContext, devices, expect, type Page, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHOTO, PORTRAIT_PHOTO, TALL_PHOTO, VERY_TALL_PHOTO, WIDE_PHOTO } from './fixtures';
import { deliverPaidWebhook, lastCheckoutSession } from './helpers';

/** Two seconds of generated audio, shared with the API's tests. */
const VOICE = new URL('../../api/test/fixtures/voice.m4a', import.meta.url);

const API = 'http://localhost:4000';
const WEB = 'http://localhost:3000';

/** A text of exactly `length` characters, made of a phrase repeated. */
const filled = (phrase: string, length: number) =>
  `${phrase} `
    .repeat(Math.ceil(length / (phrase.length + 1)))
    .slice(0, length)
    .trim()
    .padEnd(length, '.');

/**
 * A published gift in Papel Recortado, made through the API, which is quicker than the editor.
 * A paid direction is published by its payment.
 */
async function paperCutGift(
  template: 'BASIC' | 'GIFT_BOX' | 'SCRATCH_CARD' | 'TICKET' = 'BASIC',
  artDirection: 'PAPER_CUT' | 'MIDNIGHT_POST' | 'WINTER_NOTEBOOK' = 'PAPER_CUT',
  // Texts as long as the contract allows, to see that they stay inside their place.
  full = false,
  // A voice note with this caption, as the first card.
  voiceCaption?: string,
  // The photos of the photo cards, one card each, in this order.
  photos: readonly Buffer[] = [PHOTO],
  // A photo for the voice note, when there is one.
  voicePhoto?: Buffer,
  // The text of each photo card, in the order of `photos`; a short question when not given.
  texts: readonly string[] = [],
  // A photo for the prize, when there is one.
  prizePhoto?: Buffer,
): Promise<string> {
  const created = (await (
    await fetch(`${API}/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locale: 'en' }),
    })
  ).json()) as { gift: { id: string; grant: string }; editToken: string };
  const { id, grant } = created.gift;
  const edit = async (method: string, path: string, body: object) => {
    const response = await fetch(`${API}/gifts/${id}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-edit-token': created.editToken },
      body: JSON.stringify(body),
    });
    expect(response.ok, `${method} ${path}`).toBe(true);
    return response.json() as Promise<{ grant: string; slug: string; status: string }>;
  };
  const uploadPhoto = async (photo: Buffer) => {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(photo)], { type: 'image/png' }), 'photo.png');
    return (await (
      await fetch(`${API}/media/images`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${grant}` },
        body: form,
      })
    ).json()) as { url: string };
  };
  const uploaded = await Promise.all(photos.map(uploadPhoto));
  const voiceImage = voicePhoto ? (await uploadPhoto(voicePhoto)).url : null;
  const prizeImage = prizePhoto ? (await uploadPhoto(prizePhoto)).url : null;

  if (voiceCaption !== undefined) {
    const audio = new FormData();
    audio.append(
      'file',
      new Blob([new Uint8Array(readFileSync(VOICE))], { type: 'audio/mp4' }),
      'voice.m4a',
    );
    const recorded = (await (
      await fetch(`${API}/media/audio`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${grant}` },
        body: audio,
      })
    ).json()) as { url: string };
    await edit('POST', '/cards', {
      type: 'AUDIO_NOTE',
      payload: { audioUrl: recorded.url, caption: voiceCaption, imageUrl: voiceImage },
    });
  }
  for (const [index, { url }] of uploaded.entries()) {
    await edit('POST', '/cards', {
      type: 'PHOTO_TEXT',
      payload: { imageUrl: url, text: texts[index] ?? 'Remember this day?' },
    });
  }
  await edit('POST', '/cards', {
    type: 'TRIVIA',
    payload: full
      ? {
          question: filled('Where did we meet, do you remember?', 140),
          options: [1, 2, 3, 4].map((option) => filled(`Option ${option}, a long answer`, 60)),
          correctIndex: 1,
          successMessage: filled('Yes! I knew you would not forget it.', 140),
        }
      : { question: 'Where did we meet?', options: ['Paris', 'Lisbon'], correctIndex: 1 },
  });
  const ready = await edit('PATCH', '', {
    recipientName: 'Sarah',
    senderName: 'Juan',
    artDirection,
    reveal: full
      ? {
          template,
          headline: filled('We are going to Lisbon', 60),
          detail: filled('14 March, 09:40', 60),
          message: filled('Pack light, we leave on Friday.', 500),
        }
      : { template, headline: 'We are going to Lisbon', message: 'Pack light.' },
  });
  if (prizeImage) {
    await edit('PATCH', '', { reveal: { imageUrl: prizeImage } });
    // Its size reaches the gift a moment after, from the media module.
    await expect
      .poll(async () => {
        const gift = (await (
          await fetch(`${API}/gifts/${id}`, { headers: { 'x-edit-token': created.editToken } })
        ).json()) as { reveal: { imageMeta: object | null } };
        return gift.reveal.imageMeta;
      })
      .not.toBeNull();
  }
  const checkout = await fetch(`${API}/payments/checkout-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ready.grant}` },
    body: JSON.stringify({ giftId: id, successUrl: `${WEB}/paid`, cancelUrl: `${WEB}/cancel` }),
  });
  expect(checkout.ok, 'checkout session').toBe(true);
  expect(await deliverPaidWebhook(await lastCheckoutSession(), 499)).toBe(200);
  const published = (await (
    await fetch(`${API}/gifts/${id}`, { headers: { 'x-edit-token': created.editToken } })
  ).json()) as { slug: string; status: string };
  expect(published.status).toBe('PUBLISHED');
  return published.slug;
}

const stage = (page: Page) => page.getByTestId('stage');
/** A tap on the right of the screen, away from anything of the memory. */
const tapForward = (page: Page) => {
  const { width } = page.viewportSize() ?? { width: 390 };
  return page.mouse.click(width - 40, 60);
};

async function open(context: BrowserContext, slug: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`/${slug}`);
  return page;
}

test('a recipient lives a gift in Papel Recortado from the cover to the end, at their own pace', async ({
  browser,
}) => {
  const slug = await paperCutGift();
  const context = await browser.newContext({ ...devices['Pixel 7'], locale: 'es-ES' });
  const page = await open(context, slug);

  // The cover, in the look and the typefaces of the direction.
  await expect(stage(page)).toHaveClass(/\bth-a\b/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('For Sarah');
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('600 60px Fraunces') && document.fonts.check('16px Outfit');
    }),
  ).toBe(true);
  expect(
    await page.evaluate(() => getComputedStyle(document.querySelector('.a0 h1')!).fontFamily),
  ).toContain('Fraunces');

  // The stage is whole and centred on the screen, scaled to it.
  const viewport = page.viewportSize()!;
  const box = (await stage(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(-0.5);
  expect(box.y).toBeGreaterThanOrEqual(-0.5);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 0.5);
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(1);
  // As large as the screen allows: it touches the screen on its tighter side.
  const scale = Math.min(viewport.width / 390, viewport.height / 844);
  expect(box.width).toBeCloseTo(390 * scale, 0);
  expect(box.height).toBeCloseTo(844 * scale, 0);

  // Nothing moves by itself.
  await page.waitForTimeout(4000);
  await expect(page.getByText('Tap to begin')).toBeVisible();

  await tapForward(page);
  await expect(page.getByText('Remember this day?')).toBeVisible();
  await expect(page.locator('.ph img')).toHaveAttribute('src', /\/gifts\/.+\.webp$/);
  // The message sits on the screen. Whatever the composition, it only does when the stylesheets
  // reach the page in the order of the design: loaded the other way round it lands below it.
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  const message = (await page.getByText('Remember this day?').boundingBox())!;
  expect(message.x).toBeGreaterThanOrEqual(0);
  expect(message.x + message.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(message.y + message.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  // A tap on the left goes back, and forward again.
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await page.mouse.click(30, 60);
  await expect(page.getByText('Tap to begin')).toBeVisible();
  await tapForward(page);
  await expect(page.getByText('Remember this day?')).toBeVisible();

  // The trivia holds the way until it is solved.
  await tapForward(page);
  await expect(page.getByRole('heading', { name: 'Where did we meet?' })).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await tapForward(page);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('heading', { name: 'Where did we meet?' })).toBeVisible();
  await page.getByRole('button', { name: 'Paris' }).click({ force: true });
  await expect(page.getByText('Not quite. Try again.')).toBeVisible();
  await page.getByRole('button', { name: 'Lisbon' }).click({ force: true });
  await expect(stage(page)).toHaveClass(/\bwon\b/);

  // The surprise: a stray tap does not leave it; opening it shows the prize.
  await tapForward(page);
  const envelope = page.getByRole('button', { name: 'Open the envelope' });
  await expect(envelope).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await tapForward(page);
  await page.waitForTimeout(1500);
  await expect(envelope).toBeVisible();
  await envelope.click({ force: true });
  await expect(stage(page)).toHaveClass(/\bdone\b/, { timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'We are going to Lisbon' })).toBeVisible();

  // The end: a paid gift carries no watermark, and can be lived again.
  await tapForward(page);
  await expect(page.getByRole('heading', { name: 'With love, Sarah' })).toBeVisible();
  await expect(page.getByTestId('watermark')).toHaveCount(0);
  await page.getByRole('button', { name: 'Watch again' }).click({ force: true });
  await expect(page.getByText('Tap to begin')).toBeVisible();
  await context.close();
});

test('the stage fits a short phone without being cut on either side, and is never seen unscaled', async ({
  browser,
}) => {
  const slug = await paperCutGift();
  // An iPhone SE: shorter than the stage even at its smallest scale.
  const context = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  // Without scripts the page is what the server sent: the stage must not show at the wrong size.
  const still = await browser.newContext({
    viewport: { width: 375, height: 667 },
    javaScriptEnabled: false,
  });
  const before = await open(still, slug);
  await expect(before.getByTestId('stage')).toBeHidden();
  await still.close();

  const page = await open(context, slug);
  await expect(stage(page)).toBeVisible();
  await expect(page.locator('.kd-frame')).toHaveAttribute('data-kd-band', 'compact');
  const frame = (await page.locator('.kd-frame').boundingBox())!;
  const box = (await stage(page).boundingBox())!;
  // Scaled to its smallest, and as much is cut above as below: centred, not pushed to one side.
  expect(box.width).toBeCloseTo(390 * 0.85, 0);
  expect(Math.abs(box.x + box.width / 2 - (frame.x + frame.width / 2))).toBeLessThan(1);
  expect(Math.abs(box.y + box.height / 2 - (frame.y + frame.height / 2))).toBeLessThan(1);
  expect(box.height).toBeLessThanOrEqual(frame.height + 1);
  // The way to begin is on screen.
  const start = (await page.getByText('Tap to begin').boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(667);
  await context.close();
});

/** From the cover to the surprise, solving the trivia on the way. */
async function toSurprise(page: Page): Promise<void> {
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await tapForward(page);
  await expect(page.getByText('Remember this day?')).toBeVisible();
  await tapForward(page);
  await expect(page.getByRole('heading', { name: 'Where did we meet?' })).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await page.getByRole('button', { name: 'Lisbon' }).click({ force: true });
  await expect(stage(page)).toHaveClass(/\bwon\b/);
  await tapForward(page);
}

test('the scratch card gives way when rubbed, and letting go is not a tap', async ({ browser }) => {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await open(context, await paperCutGift('SCRATCH_CARD'));
  await toSurprise(page);
  const surface = page.getByTestId('scratch-surface');
  await expect(surface).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bxm-scr\b.*\bvis\b|\bvis\b.*\bxm-scr\b/, {
    timeout: 10_000,
  });
  await expect(page.getByText('Scratch with your finger to uncover it')).toBeVisible();

  // Back and forth across the surface, top to bottom, without letting go. A mouse does it here:
  // what only a finger does (the browser taking the gesture for a scroll) is not covered.
  const area = (await surface.boundingBox())!;
  await page.mouse.move(area.x + 20, area.y + 20);
  await page.mouse.down();
  let rows = 0;
  for (let y = 20; y < area.height - 10; y += 16) {
    await page.mouse.move(area.x + area.width - 20, area.y + y, { steps: 6 });
    await page.mouse.move(area.x + 20, area.y + y + 8, { steps: 6 });
    rows += 1;
    if (rows === 6) await expect(page.getByText(/Keep scratching · \d+ %/)).toBeVisible();
    if (await stage(page).evaluate((element) => element.classList.contains('done'))) break;
  }
  await expect(stage(page)).toHaveClass(/\bdone\b/);
  // It gave way before the whole surface was rubbed.
  expect(rows).toBeLessThan(Math.floor((area.height - 30) / 16));
  await expect(page.getByRole('heading', { name: 'We are going to Lisbon' })).toBeVisible();

  // Let go on what is now the bare stage: that ends the gesture, it is not a tap.
  await page.mouse.up();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('heading', { name: 'We are going to Lisbon' })).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bxm-scr\b/);
  await context.close();
});

// Moved here from the premium journey, which it made too long: the same surface, with a mouse on a
// laptop, reached by the keyboard.
test('the scratch card gives way to a mouse on a laptop, and dragging on after it is not a tap', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const laptop = await context.newPage();
  // Keyboard navigation only exists once the page is interactive.
  await laptop.goto(`/${await paperCutGift('SCRATCH_CARD')}`, { waitUntil: 'networkidle' });
  await expect(stage(laptop)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await laptop.keyboard.press('ArrowRight');
  await expect(laptop.getByText('Remember this day?')).toBeVisible();
  await expect(stage(laptop)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await laptop.keyboard.press('ArrowRight');
  await expect(laptop.getByRole('heading', { name: 'Where did we meet?' })).toBeVisible();
  await expect(stage(laptop)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await laptop.getByRole('button', { name: 'Lisbon' }).click({ force: true });
  await expect(stage(laptop)).toHaveClass(/\bwon\b/);
  await laptop.keyboard.press('ArrowRight');
  const canvas = laptop.getByTestId('scratch-surface');
  await expect(canvas).toBeVisible();
  await expect(stage(laptop)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await expect(canvas).toHaveCSS('opacity', '1');
  // Eight strokes across, each its own press, all of them whatever happens: the surface gives way
  // somewhere in the middle, and the strokes after it cross the bare stage. Those are drags, not
  // taps: the prize stays.
  const area = (await canvas.boundingBox())!;
  for (let row = 0; row < 8; row += 1) {
    const y = area.y + 14 + (row * (area.height - 28)) / 7;
    await laptop.mouse.move(area.x + 6, y);
    await laptop.mouse.down();
    await laptop.mouse.move(area.x + area.width - 6, y, { steps: 12 });
    await laptop.mouse.up();
  }
  await expect(stage(laptop)).toHaveClass(/\bdone\b/);
  await expect(canvas).toHaveCSS('opacity', '0');
  await expect(laptop.getByRole('heading', { name: 'We are going to Lisbon' })).toBeVisible();
  await expect(stage(laptop)).toHaveClass(/\bxm-scr\b/);
  await context.close();
});

test('the stub of the boarding pass springs back from a short pull and tears off with a long one', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await open(context, await paperCutGift('TICKET'));
  await toSurprise(page);
  const stub = page.getByRole('button', { name: /tear off the stub/i });
  await expect(stub).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await expect(page.getByRole('img', { name: 'Destination hidden' })).toBeVisible();

  const pull = async (distance: number) => {
    const box = (await stub.boundingBox())!;
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 30 + distance, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
  };
  await pull(40);
  await page.waitForTimeout(600);
  await expect(stage(page)).not.toHaveClass(/\bs1\b/);
  await expect(page.getByRole('img', { name: 'Destination hidden' })).toBeVisible();

  await pull(160);
  await expect(stage(page)).toHaveClass(/\bs1\b/);
  await expect(page.getByRole('img', { name: 'Destination: LISBON' })).toBeVisible({
    timeout: 10_000,
  });
  await expect(stage(page)).toHaveClass(/\bdone\b/, { timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'We are going to Lisbon' })).toBeVisible();
  await context.close();
});

/** A published gift in the default direction, which is free: no payment involved. */
async function defaultGift(
  card = 'Remember this day?',
  message = '',
  names = { recipient: 'Sarah', sender: '' },
  // The photo of the card, if it has one.
  photo: Buffer | null = null,
): Promise<string> {
  const created = (await (
    await fetch(`${API}/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locale: 'en' }),
    })
  ).json()) as { gift: { id: string }; editToken: string };
  const call = async (method: string, path: string, body?: object) => {
    const response = await fetch(`${API}/gifts/${created.gift.id}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-edit-token': created.editToken },
      body: body ? JSON.stringify(body) : undefined,
    });
    expect(response.ok, `${method} ${path}`).toBe(true);
    return response.json() as Promise<{ slug: string }>;
  };
  let imageUrl: string | null = null;
  if (photo) {
    const { grant } = (await (
      await fetch(`${API}/gifts/${created.gift.id}`, {
        headers: { 'x-edit-token': created.editToken },
      })
    ).json()) as { grant: string };
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(photo)], { type: 'image/png' }), 'photo.png');
    const uploaded = (await (
      await fetch(`${API}/media/images`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${grant}` },
        body: form,
      })
    ).json()) as { url: string };
    imageUrl = uploaded.url;
  }
  await call('POST', '/cards', { type: 'PHOTO_TEXT', payload: { imageUrl, text: card } });
  await call('PATCH', '', {
    recipientName: names.recipient,
    senderName: names.sender,
    reveal: { headline: 'Lisbon', message },
  });
  return (await call('POST', '/publish')).slug;
}

/** Everything a page downloads: stylesheets and scripts with their text, and the fonts by URL. */
async function downloadsOf(page: Page, slug: string) {
  const texts: Promise<{ url: string; text: string }>[] = [];
  const fonts: string[] = [];
  page.on('response', (response) => {
    const url = response.url();
    if (/\.woff2(\?|$)/.test(url)) fonts.push(url);
    if (/\.(css|js)(\?|$)/.test(url)) {
      texts.push(response.text().then((text) => ({ url, text })));
    }
  });
  await page.goto(`/${slug}`);
  await page.waitForLoadState('networkidle');
  return { files: await Promise.all(texts), fonts };
}

test('each direction downloads its own look and nothing of the others', async ({ browser }) => {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  // What is only one direction's: rules of its own stylesheets, the markup of its kit in its
  // scripts, and its typefaces. The stage and the surprise are shared by all.
  const OWN = {
    'th-a': {
      styles: ['.a10-scene', '.rsunw'],
      scripts: ['a10-scene', 'rsunw'],
      fonts: /fraunces|outfit/i,
    },
    'th-b': {
      styles: ['.b10-card', '.kd-hw-s'],
      scripts: ['b10-card', 'kd-hw-s'],
      fonts: /caveat|caslon|special-elite/i,
    },
    'th-c': {
      styles: ['.c10-card', '.rrays'],
      scripts: ['c10-card', 'rrays'],
      fonts: /bodoni|jost/i,
    },
  };
  type Theme = keyof typeof OWN;
  type Files = { url: string; text: string }[];
  const marksIn = (files: Files, marks: string[]) =>
    marks.filter((mark) => files.some((file) => file.text.includes(mark)));
  const stylesOf = (files: Files) => files.filter((file) => /\.css(\?|$)/.test(file.url));
  const scriptsOf = (files: Files) => files.filter((file) => /\.js(\?|$)/.test(file.url));

  const seen = new Map<Theme, Awaited<ReturnType<typeof downloadsOf>>>();
  for (const [theme, slug] of [
    ['th-a', await paperCutGift()],
    ['th-b', await defaultGift()],
    ['th-c', await paperCutGift('BASIC', 'MIDNIGHT_POST')],
  ] as const) {
    const page = await context.newPage();
    seen.set(theme, await downloadsOf(page, slug));
    await expect(page.getByTestId('stage')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await page.close();
  }
  for (const [theme, mine] of seen) {
    // Each mark must be able to fail: a gift does download every mark of its own direction.
    const own = OWN[theme];
    expect(marksIn(stylesOf(mine.files), own.styles), theme).toEqual(own.styles);
    expect(marksIn(scriptsOf(mine.files), own.scripts), theme).toEqual(own.scripts);
    expect(
      mine.fonts.some((url) => own.fonts.test(url)),
      theme,
    ).toBe(true);
    // And none of the others'.
    for (const other of Object.keys(OWN) as Theme[]) {
      if (other === theme) continue;
      const theirs = OWN[other];
      expect(
        marksIn(mine.files, [...theirs.styles, ...theirs.scripts]),
        `${theme} / ${other}`,
      ).toEqual([]);
      expect(
        mine.fonts.filter((url) => theirs.fonts.test(url)),
        `${theme} / ${other}`,
      ).toEqual([]);
    }
  }
  await context.close();
});

test('a recipient lives a gift in Correo de Medianoche from the cover to the end', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await open(context, await paperCutGift('TICKET', 'MIDNIGHT_POST'));
  await expect(stage(page)).toHaveClass(/\bth-c\b/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('For Sarah');
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  expect(
    await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('italic 62px "Bodoni Moda"') && document.fonts.check('16px Jost');
    }),
  ).toBe(true);
  expect(
    await page.evaluate(() => getComputedStyle(document.querySelector('.c0 h1')!).fontFamily),
  ).toContain('Bodoni Moda');

  await tapForward(page);
  await expect(page.getByText('Remember this day?')).toBeVisible();
  await expect(page.locator('.ph img')).toHaveAttribute('src', /\/gifts\/.+\.webp$/);
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  // The message sits on the screen: the stylesheets reached the page in the order of the design.
  const message = (await page.getByText('Remember this day?').boundingBox())!;
  expect(message.y + message.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await page.mouse.click(30, 60);
  await expect(page.getByText('Tap to begin')).toBeVisible();
  await tapForward(page);
  await expect(page.getByText('Remember this day?')).toBeVisible();

  // The trivia holds the way until it is solved.
  await tapForward(page);
  await expect(page.getByRole('heading', { name: 'Where did we meet?' })).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled();
  await tapForward(page);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('heading', { name: 'Where did we meet?' })).toBeVisible();
  await page.getByRole('button', { name: 'Paris' }).click({ force: true });
  await expect(page.getByText('Not quite. Try again.')).toBeVisible();
  await page.getByRole('button', { name: 'Lisbon' }).click({ force: true });
  await expect(stage(page)).toHaveClass(/\bwon\b/);

  // The night passage: a tap on its stub tears it and spells the destination.
  await tapForward(page);
  const stub = page.getByRole('button', { name: /tear off the stub/i });
  await expect(stub).toBeVisible();
  await expect(page.getByText('NIGHT PASSAGE')).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await expect(page.locator('.xp')).toHaveCSS('opacity', '0');
  await stub.click({ force: true });
  await expect(page.getByRole('img', { name: 'Destination: LISBON' })).toBeVisible({
    timeout: 10_000,
  });
  await expect(stage(page)).toHaveClass(/\bdone\b/, { timeout: 10_000 });
  await expect(page.locator('.xp')).toHaveCSS('opacity', '1');
  await expect(page.getByRole('heading', { name: 'We are going to Lisbon' })).toBeVisible();

  // The end: paid, so without a watermark, and it can be lived again.
  await tapForward(page);
  await expect(page.getByRole('heading', { name: 'With love, Sarah' })).toBeVisible();
  await expect(page.getByTestId('watermark')).toHaveCount(0);
  await page.getByRole('button', { name: 'Watch again' }).click({ force: true });
  await expect(page.getByText('Tap to begin')).toBeVisible();
  await context.close();
});

test('the line breaks a creator wrote are kept, in a card and in the surprise', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await open(
    context,
    await defaultGift('Te quiero mucho\nSegunda línea', 'Line one\nLine two\nLine three'),
  );
  await expect(stage(page)).toHaveClass(/\bth-b\b/);
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await tapForward(page);
  // A card without a photo is written by hand: one line of the creator, one line on the card.
  await expect(page.locator('.b10-txt .hl', { hasText: 'Te quiero mucho' })).toBeVisible();
  const lines = await page.locator('.b10-txt .hl').allTextContents();
  expect(lines).toContain('Te quiero mucho');
  expect(lines).toContain('Segunda línea');

  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await tapForward(page);
  await expect(page.getByRole('button', { name: 'Open the envelope' })).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  await page.getByRole('button', { name: 'Open the envelope' }).click({ force: true });
  await expect(stage(page)).toHaveClass(/\bdone\b/, { timeout: 10_000 });
  // The message of the prize is drawn on three lines.
  const message = page.locator('.xpm');
  await expect(message).toHaveCSS('white-space', 'pre-line');
  expect(await message.evaluate((element) => (element as HTMLElement).innerText)).toBe(
    'Line one\nLine two\nLine three',
  );
  const drawn = await message.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
  });
  expect(drawn).toBe(3);
  await context.close();
});

test('whatever a creator writes stays inside its place: a poem of sixteen lines, the longest names', async ({
  browser,
}) => {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const poem = Array.from({ length: 16 }, (_, line) => `Line number ${line + 1}`).join('\n');
  const page = await open(
    context,
    await defaultGift(poem, '', {
      recipient: 'María de los Ángeles Fernández-Villa',
      sender: 'Juan Antonio de la Torre y Villaverde',
    }),
  );
  type Box = { x: number; y: number; width: number; height: number };
  const inside = (inner: Box, outer: Box) =>
    inner.x >= outer.x - 1 &&
    inner.y >= outer.y - 1 &&
    inner.x + inner.width <= outer.x + outer.width + 1 &&
    inner.y + inner.height <= outer.y + outer.height + 1;

  // The cover: the names keep to the tag.
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  const tag = (await page.locator('.b0-tag').boundingBox())!;
  expect(inside((await page.getByRole('heading', { level: 1 }).boundingBox())!, tag)).toBe(true);
  expect(inside((await page.locator('.b0 .from').boundingBox())!, tag)).toBe(true);

  // The postcard: every one of the sixteen lines, the greeting and the signature are on the card.
  await tapForward(page);
  await expect(page.locator('.b10-txt .hl', { hasText: 'Line number 16' })).toBeVisible();
  await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
  const card = (await page.locator('.b10-card').boundingBox())!;
  const lines = page.locator('.b10-txt .hl');
  expect(await lines.count()).toBeGreaterThanOrEqual(18);
  for (const line of await lines.all()) {
    expect(inside((await line.boundingBox())!, card), (await line.textContent()) ?? '').toBe(true);
  }
  await expect(page.locator('.b10-txt .b10-sig').last()).toContainText('Villaverde');
  // It was shrunk to fit, and only as much as it had to be.
  const zoom = Number(await page.locator('.b10-txt').evaluate((element) => element.style.zoom));
  expect(zoom).toBeGreaterThan(0.45);
  expect(zoom).toBeLessThan(1);
  // Not more than it had to be: the last line ends near the bottom of the card, not half-way up.
  const last = (await lines.last().boundingBox())!;
  expect(card.y + card.height - (last.y + last.height)).toBeLessThan(40);
  // And it stays in its place: under the printed heading of the card, not over it.
  const heading = (await page.locator('.b10-h').boundingBox())!;
  const first = (await lines.first().boundingBox())!;
  expect(first.y).toBeGreaterThanOrEqual(heading.y + heading.height);
  await context.close();
});

// A landscape photo gives the polaroid its lowest frame, a portrait its tallest (a taller photo is
// as tall, only narrower).
for (const [shape, picture] of [
  ['landscape', PHOTO],
  ['portrait', PORTRAIT_PHOTO],
] as const) {
  test(`a poem under a ${shape} photo stays whole and readable on a short phone`, async ({
    browser,
  }) => {
    // An iPhone SE: the least room there is, with the stage at its smallest scale.
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const poem = Array.from({ length: 16 }, (_, line) => `Line number ${line + 1}`).join('\n');
    const page = await open(
      context,
      await defaultGift(poem, '', { recipient: 'Sarah', sender: '' }, picture),
    );
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await tapForward(page);
    const message = page.locator('.msg.lt');
    await expect(message.locator('.ch').last()).toHaveCSS('opacity', '1', { timeout: 10_000 });
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    // The composition with the most room for text, not the one its photo would otherwise get.
    await expect(page.locator('.cp.b1 .pola')).toBeVisible();
    await expect(message.locator('br')).toHaveCount(15);

    // The photo is not pushed off the top, the last line is not past the bottom.
    const photo = (await page.locator('.pola').boundingBox())!;
    const text = (await message.boundingBox())!;
    expect(photo.y).toBeGreaterThanOrEqual(0);
    expect(text.y + text.height).toBeLessThanOrEqual(667);
    // And it can still be read: the letters are at least 12 real pixels.
    const size = await message.evaluate((element) => {
      const letter = element.querySelector('.ch')!;
      const scale = element.closest('.stage')!.getBoundingClientRect().width / 390;
      return (
        parseFloat(getComputedStyle(letter).fontSize) *
        (Number((element as HTMLElement).style.zoom) || 1) *
        scale
      );
    });
    expect(size).toBeGreaterThanOrEqual(12);
    await context.close();
  });
}

for (const [direction, theme] of [
  ['WINTER_NOTEBOOK', 'th-b'],
  ['PAPER_CUT', 'th-a'],
  ['MIDNIGHT_POST', 'th-c'],
] as const) {
  test(`a trivia and a prize as long as they can be stay on a short phone (${direction})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await open(context, await paperCutGift('BASIC', direction, true));
    await expect(stage(page)).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await tapForward(page);
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await tapForward(page);
    const question = page.getByRole('heading', { level: 1 });
    await expect(question).toBeVisible();
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    const onScreen = async (locator: typeof question, what: string) => {
      const box = (await locator.boundingBox())!;
      expect(box.y, `${what}: top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${what}: bottom`).toBeLessThanOrEqual(667);
    };
    await onScreen(question, 'question');
    await onScreen(page.locator('.answers'), 'answers');

    // Solved: the message is written under the answers, and all of it is still on screen.
    await page.getByRole('button', { name: /^Option 2/ }).click({ force: true });
    await expect(stage(page)).toHaveClass(/\bwon\b/);
    await page.waitForTimeout(1500);
    await onScreen(question, 'question, solved');
    await onScreen(page.locator('.answers'), 'answers, solved');
    await onScreen(page.locator('.okmsg'), 'message, solved');
    // The three give way together: none is shrunk much more than the others.
    const zooms = await Promise.all(
      ['.q', '.answers', '.okmsg'].map((part) =>
        page
          .locator(`.tv ${part}`)
          .evaluate((element) => Number((element as HTMLElement).style.zoom) || 1),
      ),
    );
    expect(Math.min(...zooms)).toBeGreaterThan(0.6);
    expect(Math.max(...zooms) - Math.min(...zooms)).toBeLessThan(0.02);

    // The prize: its card ends above the link under it.
    await tapForward(page);
    const envelope = page.getByRole('button', { name: 'Open the envelope' });
    await expect(envelope).toBeVisible();
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await envelope.click({ force: true });
    await expect(stage(page)).toHaveClass(/\bdone\b/, { timeout: 10_000 });
    await expect(page.locator('.xp')).toHaveCSS('opacity', '1');
    await page.waitForTimeout(1500);
    const prize = (await page.locator('.xp').boundingBox())!;
    const link = (await page.getByRole('button', { name: 'Wrap it again' }).boundingBox())!;
    expect(prize.y).toBeGreaterThanOrEqual(0);
    expect(prize.y + prize.height).toBeLessThanOrEqual(link.y);
    // Shrunk to fit, and not more than it had to be: it ends close above the link, as wide and
    // as centred as the design has it.
    expect(
      Number(await page.locator('.xp').evaluate((card) => (card as HTMLElement).style.zoom)),
    ).toBeLessThan(1);
    expect(link.y - (prize.y + prize.height)).toBeLessThan(70);
    const frame = (await stage(page).boundingBox())!;
    const left = prize.x - frame.x;
    const right = frame.x + frame.width - (prize.x + prize.width);
    expect(Math.abs(left - right)).toBeLessThan(3);
    await context.close();
  });
}

for (const [direction, theme] of [
  ['WINTER_NOTEBOOK', 'th-b'],
  ['PAPER_CUT', 'th-a'],
  ['MIDNIGHT_POST', 'th-c'],
] as const) {
  test(`the caption of a voice note reads on a short phone, short or long (${direction})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    /** The caption on stage: its real size in pixels, how much it was shrunk, where it ends. */
    const captionOf = async (text: string) => {
      const page = await open(context, await paperCutGift('BASIC', direction, false, text));
      await expect(stage(page)).toHaveClass(new RegExp(`\\b${theme}\\b`));
      await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
      await tapForward(page);
      const caption = page.locator('.cap');
      await expect(caption).toHaveText(text);
      await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
      const box = (await caption.boundingBox())!;
      const measured = await caption.evaluate((element) => {
        const zoom = Number((element as HTMLElement).style.zoom) || 1;
        const scale = element.closest('.stage')!.getBoundingClientRect().width / 390;
        return { zoom, size: parseFloat(getComputedStyle(element).fontSize) * zoom * scale };
      });
      await page.close();
      return { ...measured, bottom: box.y + box.height, top: box.y };
    };

    // An ordinary caption is left as the design has it.
    const short = await captionOf('For when you miss me');
    expect(short.zoom).toBe(1);
    expect(short.size).toBeGreaterThanOrEqual(13);
    expect(short.bottom).toBeLessThanOrEqual(667);

    // The longest one is shrunk only as much as it takes to end on the screen.
    const long = await captionOf(filled('For when you miss me, listen to this again.', 140));
    expect(long.bottom).toBeLessThanOrEqual(667);
    expect(long.top).toBeGreaterThan(500);
    expect(long.size).toBeGreaterThanOrEqual(8);
    await context.close();
  });
}

for (const [direction, theme] of [
  ['WINTER_NOTEBOOK', 'th-b'],
  ['PAPER_CUT', 'th-a'],
  ['MIDNIGHT_POST', 'th-c'],
] as const) {
  test(`the longest prize stays under the scratch surface until it is scratched (${direction})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await open(context, await paperCutGift('SCRATCH_CARD', direction, true));
    await expect(stage(page)).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await tapForward(page);
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await tapForward(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await page.getByRole('button', { name: /^Option 2/ }).click({ force: true });
    await expect(stage(page)).toHaveClass(/\bwon\b/);
    await tapForward(page);
    const surface = page.getByTestId('scratch-surface');
    await expect(surface).toBeVisible();
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    await expect(surface).toHaveCSS('opacity', '1');

    // Nothing of the prize shows around the surface: every text of it is behind the surface.
    const cover = (await surface.boundingBox())!;
    for (const part of ['.xpt', '.xpd', '.xpm']) {
      const box = (await page.locator(`.xp ${part}`).boundingBox())!;
      expect(box.y, `${part}: top`).toBeGreaterThanOrEqual(cover.y - 1);
      expect(box.y + box.height, `${part}: bottom`).toBeLessThanOrEqual(cover.y + cover.height + 1);
      expect(box.x, `${part}: left`).toBeGreaterThanOrEqual(cover.x - 1);
      expect(box.x + box.width, `${part}: right`).toBeLessThanOrEqual(cover.x + cover.width + 1);
    }
    // It was shrunk to fit its card, which keeps the size of the surface.
    const card = page.locator('.xp');
    expect(
      Number(await card.evaluate((element) => (element as HTMLElement).style.zoom)),
    ).toBeLessThan(1);
    const box = (await card.boundingBox())!;
    // (Within a few pixels: a direction may tilt the surface a little.)
    expect(Math.abs(box.height - cover.height)).toBeLessThan(10);
    expect(Math.abs(box.width - cover.width)).toBeLessThan(10);
    await context.close();
  });
}

/** The photo frames of every direction, and the element that holds the photo in each. */
const PHOTO_FRAMES = [
  '.a1 .ph.popf',
  '.a2 .ph.full',
  '.a10-ph > .ph',
  '.b1 .ph.popf',
  '.b10-ph > .ph',
  '.wb .vph .ph',
  '.c1c .ph.popf',
  '.c10-phw',
].join(', ');

for (const [direction, photos, voicePhoto, frames] of [
  // Each list of photos takes a direction through every composition that frames a photo.
  // The fourth goes to the layers with a photo wider than a landscape, their widest.
  ['PAPER_CUT', [PORTRAIT_PHOTO, TALL_PHOTO, PHOTO, WIDE_PHOTO], undefined, 4],
  // The small polaroid of a voice note too, with a photo taller than its box.
  ['WINTER_NOTEBOOK', [PORTRAIT_PHOTO, TALL_PHOTO, WIDE_PHOTO], TALL_PHOTO, 3],
  ['MIDNIGHT_POST', [TALL_PHOTO, PHOTO, WIDE_PHOTO], undefined, 2],
] as const) {
  for (const [screen, viewport] of [
    ['a short phone', { width: 375, height: 667 }],
    ['a laptop', { width: 1280, height: 800 }],
  ] as const) {
    test(`a photo frame takes the shape of its photo and stays on the stage (${direction}, ${screen})`, async ({
      browser,
    }) => {
      const slug = await paperCutGift(
        'BASIC',
        direction,
        false,
        voicePhoto ? 'Listen' : undefined,
        photos,
        voicePhoto,
      );
      const cards = photos.length + (voicePhoto ? 1 : 0);
      const context = await browser.newContext({ viewport });
      const page = await open(context, slug);
      await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
      let seen = 0;
      for (let card = 0; card < cards; card += 1) {
        await tapForward(page);
        // The next memory is on stage (the cover is the first segment), and has come in.
        await expect(page.locator('.kd-progress span[data-past="true"]')).toHaveCount(card + 2);
        await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
        const frame = page.locator(PHOTO_FRAMES);
        // The torn window and the iris are not frames of the photo's shape.
        if ((await frame.count()) === 0) continue;
        seen += 1;
        await expect(frame.locator('img').first()).toHaveJSProperty('complete', true);
        // Entrances and the slow zoom of a photo are taken to their end: what is measured is where
        // the frame rests. Endless ambient motion stays, within the margin below.
        await page.evaluate(() => {
          for (const animation of document.getAnimations()) {
            if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
          }
        });
        const measured = await frame.first().evaluate((element) => {
          const box = element as HTMLElement;
          const image = box.querySelector('img')!;
          const rect = box.getBoundingClientRect();
          const stage = box.closest('.stage')!.getBoundingClientRect();
          // The paper layers also draw sheets around their photo; the outermost must fit too.
          const sheet = box.closest('.a2')?.querySelector('.a2-l3')?.getBoundingClientRect();
          return {
            sheet: sheet ? sheet.left >= stage.left - 8 && sheet.right <= stage.right + 8 : true,
            frame: box.offsetWidth / box.offsetHeight,
            photo: image.naturalWidth / image.naturalHeight,
            inside:
              rect.left >= stage.left - 8 &&
              rect.right <= stage.right + 8 &&
              rect.top >= Math.max(stage.top, 0) - 8 &&
              rect.bottom <= Math.min(stage.bottom, innerHeight) + 8,
          };
        });
        const expected = measured.photo;
        const where = JSON.stringify({ viewport, card, ...measured });
        expect(Math.abs(measured.frame / expected - 1), where).toBeLessThan(0.03);
        expect(measured.inside, where).toBe(true);
        expect(measured.sheet, where).toBe(true);
      }
      expect(seen).toBe(frames);
      await context.close();
    });
  }
}

for (const [direction, memories] of [
  // Each composition with the tallest frame it can get (a portrait photo) and the longest message
  // it is chosen for: the arch holds 150 characters, the layers 110 and the postcard 280. The arch
  // is never chosen twice in a row, so the second memory goes to the layers.
  [
    'PAPER_CUT',
    [
      { length: 150, composition: '.cp.a1', frame: '.ph.popf' },
      { length: 110, composition: '.cp.a2', frame: '.a2-l1' },
      { length: 280, composition: '.cp.a10', frame: '.a10-ph' },
    ],
  ],
  [
    'MIDNIGHT_POST',
    [
      { length: 150, composition: '.cp.c1c', frame: '.ph.popf' },
      { length: 280, composition: '.cp.c10c', frame: '.c10-card' },
    ],
  ],
] as const) {
  test(`the longest message fits beside a portrait frame on a short phone (${direction})`, async ({
    browser,
  }) => {
    const slug = await paperCutGift(
      'BASIC',
      direction,
      false,
      undefined,
      memories.map(() => PORTRAIT_PHOTO),
      undefined,
      memories.map(({ length }, index) => filled(`Memory ${index + 1}, the day we met`, length)),
    );
    // An iPhone SE: the least room there is, with the stage at its smallest scale.
    const context = await browser.newContext({
      viewport: { width: 375, height: 667 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await open(context, slug);
    await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
    for (const [index, { composition, frame }] of memories.entries()) {
      await tapForward(page);
      await expect(page.locator('.kd-progress span[data-past="true"]')).toHaveCount(index + 2);
      await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
      await expect(page.locator(composition)).toBeVisible();
      await expect(page.locator(`${composition} img`).first()).toHaveJSProperty('complete', true);
      // Measured where everything rests, as in the frame test above.
      await page.evaluate(() => {
        for (const animation of document.getAnimations()) {
          if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
        }
      });
      const measured = await page.evaluate(
        ([composition, frame]) => {
          const box = (selector: string) =>
            document.querySelector(`${composition} ${selector}`)!.getBoundingClientRect();
          const message = document.querySelector<HTMLElement>(`${composition} .msg`)!;
          const stage = message.closest('.stage')!.getBoundingClientRect();
          const text = message.getBoundingClientRect();
          const held = box(frame);
          const scale = stage.width / 390;
          return {
            frame: { top: held.top, bottom: held.bottom, left: held.left, right: held.right },
            text: { top: text.top, bottom: text.bottom, left: text.left, right: text.right },
            stage: { left: stage.left, right: stage.right },
            letters:
              parseFloat(getComputedStyle(message).fontSize) *
              (Number(message.style.zoom) || 1) *
              scale,
          };
        },
        [composition, frame] as const,
      );
      const where = JSON.stringify({ index, ...measured });
      // The frame is not pushed off the top or the sides, the message is not past the bottom or the
      // sides.
      expect(measured.frame.top, where).toBeGreaterThanOrEqual(0);
      expect(measured.frame.left, where).toBeGreaterThanOrEqual(measured.stage.left - 1);
      expect(measured.frame.right, where).toBeLessThanOrEqual(measured.stage.right + 1);
      expect(measured.text.bottom, where).toBeLessThanOrEqual(667);
      expect(measured.text.left, where).toBeGreaterThanOrEqual(measured.stage.left - 1);
      expect(measured.text.right, where).toBeLessThanOrEqual(measured.stage.right + 1);
      // The message is under its frame, not over it; the layers lay it on the photo by design.
      if (composition !== '.cp.a2') {
        expect(measured.text.top, where).toBeGreaterThanOrEqual(measured.frame.bottom - 1);
      }
      // And it can still be read: the letters are at least 12 real pixels.
      expect(measured.letters, where).toBeGreaterThanOrEqual(12);
    }
    await context.close();
  });
}

// Each with the box its design gives the photo of the prize, in stage pixels: the photo takes as
// much of it as its proportion allows.
for (const [direction, prize, [boxWidth, boxHeight]] of [
  ['WINTER_NOTEBOOK', '.xpph', [270, 164]],
  ['PAPER_CUT', '.xpst > .ph', [120.8, 144.8]],
  ['MIDNIGHT_POST', '.xpph', [150, 170]],
] as const) {
  for (const [shape, picture] of [
    ['tall', TALL_PHOTO],
    ['very tall', VERY_TALL_PHOTO],
    ['wide', WIDE_PHOTO],
  ] as const) {
    test(`the photo of the prize takes the shape of a ${shape} photo (${direction})`, async ({
      browser,
    }) => {
      const slug = await paperCutGift(
        'BASIC',
        direction,
        false,
        undefined,
        [PHOTO],
        undefined,
        [],
        picture,
      );
      const context = await browser.newContext({ ...devices['Pixel 7'] });
      const page = await open(context, slug);
      // To the surprise by the progress bar: Cuaderno de Invierno writes its texts letter by letter.
      for (const segment of [2, 3]) {
        await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
        await tapForward(page);
        await expect(page.locator('.kd-progress span[data-past="true"]')).toHaveCount(segment);
      }
      await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
      await page.getByRole('button', { name: 'Lisbon' }).click({ force: true });
      await expect(stage(page)).toHaveClass(/\bwon\b/);
      await tapForward(page);
      await expect(stage(page)).toHaveClass(/\bvis\b/, { timeout: 10_000 });
      await page.getByRole('button', { name: 'Open the envelope' }).click({ force: true });
      await expect(stage(page)).toHaveClass(/\bdone\b/, { timeout: 10_000 });
      const frame = page.locator(`.xp ${prize}`);
      await expect(frame.locator('img')).toHaveJSProperty('complete', true);
      await page.evaluate(() => {
        for (const animation of document.getAnimations()) {
          if (animation.effect?.getTiming().iterations !== Infinity) animation.finish();
        }
      });
      const measured = await frame.evaluate((element) => {
        // The image fills the inside of the frame, whatever border the direction draws around it.
        const image = element.querySelector('img')!;
        const rect = element.getBoundingClientRect();
        const card = element.closest('.xp')!.getBoundingClientRect();
        return {
          frame: image.offsetWidth / image.offsetHeight,
          photo: image.naturalWidth / image.naturalHeight,
          // In stage pixels: layout sizes are not scaled by the stage or fitted by the card.
          width: image.offsetWidth,
          inside:
            rect.left >= card.left - 8 &&
            rect.right <= card.right + 8 &&
            rect.top >= card.top - 8 &&
            rect.bottom <= card.bottom + 8,
        };
      });
      const expected = measured.photo;
      const where = JSON.stringify(measured);
      expect(Math.abs(measured.frame / expected - 1), where).toBeLessThan(0.03);
      expect(measured.inside, where).toBe(true);
      // And as large as the designed box lets a photo of that proportion be: never a sliver.
      expect(
        Math.abs(measured.width - Math.min(boxWidth, boxHeight * measured.photo)),
        where,
      ).toBeLessThan(2);
      await context.close();
    });
  }
}
