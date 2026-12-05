import type { PublicGift, RevealTemplate } from '@remember-me/shared-types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { englishLabels } from '../../../test/experience-labels';
import { GiftExperience } from './GiftExperience';
import { weightOf } from './StageExperience';
import PaperCutExperience from './directions/PaperCutExperience';
import MidnightPostExperience from './directions/MidnightPostExperience';
import WinterNotebookExperience from './directions/WinterNotebookExperience';

const photo = 'https://media.test/gifts/g/photo.webp';
const portrait = { width: 1200, height: 1600 };

function gift(overrides: Partial<PublicGift> = {}): PublicGift {
  return {
    slug: 'x9k2bd7m',
    locale: 'en',
    artDirection: 'PAPER_CUT',
    recipientName: 'Sarah',
    senderName: 'Juan',
    watermark: false,
    cards: [
      {
        id: 'photo',
        position: 0,
        type: 'PHOTO_TEXT',
        payload: { imageUrl: photo, imageMeta: portrait, text: 'Remember this day?' },
      },
      {
        id: 'trivia',
        position: 1,
        type: 'TRIVIA',
        payload: {
          question: 'Where did we meet?',
          options: ['Paris', 'Lisbon', 'Rome'],
          correctIndex: 1,
          successMessage: 'Row 7!',
        },
      },
    ],
    reveal: {
      template: 'GIFT_BOX',
      headline: 'We are going to Lisbon',
      message: 'Pack light.',
      detail: '14 March',
      imageUrl: null,
      imageMeta: null,
    },
    ...overrides,
  };
}

/**
 * Enough time for a memory to leave, for the clean canvas and for the next to settle. In steps:
 * React applies what a timer changed when `act` closes, and only then is the next timer set.
 */
async function settle() {
  for (let step = 0; step < 6; step += 1) await act(() => vi.advanceTimersByTimeAsync(800));
}
const key = async (name: 'ArrowRight' | 'ArrowLeft') => {
  fireEvent.keyDown(window, { key: name });
  await settle();
};
const tap = async () => {
  fireEvent.click(screen.getByTestId('stage'));
  await settle();
};
const stage = () => screen.getByTestId('stage');

function open(value: PublicGift = gift()) {
  const view = render(<PaperCutExperience gift={value} labels={englishLabels(value)} />);
  return view;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a gift in Papel Recortado', () => {
  it('opens on its cover, in the look of the direction, with the name set apart', async () => {
    open();
    expect(stage()).toHaveClass('stage', 'th-a', 'on');
    expect(stage().closest('.kd')).toHaveAttribute('data-kardoo-theme', 'paper-cut');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('For Sarah');
    expect(screen.getByRole('heading', { level: 1 }).querySelector('i')).toHaveTextContent('Sarah');
    expect(screen.getByText('From Juan')).toBeInTheDocument();
    await settle();
    expect(stage()).toHaveClass('vis');
  });

  it('moves only when asked: a tap goes on, the keyboard goes both ways', async () => {
    open();
    await settle();
    // Nothing advances by itself, however long the cover is left alone.
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText('Tap to begin')).toBeInTheDocument();

    await tap();
    expect(screen.getByText('Remember this day?')).toBeInTheDocument();
    expect(screen.queryByText('Tap to begin')).not.toBeInTheDocument();
    await key('ArrowLeft');
    expect(screen.getByText('Tap to begin')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await settle();
    expect(screen.getByText('Remember this day?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  });

  it('shows a portrait in the arch, its frame in the proportion of the photo', async () => {
    open();
    await settle();
    await tap();
    expect(document.querySelector('.cp.a1 .ph.arch img')).toHaveAttribute('src', photo);
    expect(stage()).toHaveClass('pV');
    expect(stage().style.getPropertyValue('--ar')).toBe('0.75');
    expect(stage().style.getPropertyValue('--fy')).toBe('');
    expect(screen.getByText('For Sarah · For Sarah')).toBeInTheDocument();
  });

  it('shows a card without a photo as a postcard without its stamp', async () => {
    const value = gift();
    value.cards[0] = {
      id: 'text',
      position: 0,
      type: 'PHOTO_TEXT',
      payload: { imageUrl: null, imageMeta: null, text: 'No photo of that day.' },
    };
    open(value);
    await settle();
    await tap();
    expect(document.querySelector('.cp.a10')).toHaveClass('kd-nophoto');
    expect(document.querySelector('.a10-ph')).toBeNull();
    expect(screen.getByText('Postcard No. 1 · From Juan')).toBeInTheDocument();
    expect(screen.getByText('No photo of that day.')).toBeInTheDocument();
  });

  it('keeps long messages in the composition made for them, and steps their type down', async () => {
    const long = 'A long message that goes on and on. '.repeat(7).trim();
    expect(long.length).toBeGreaterThan(150);
    const value = gift();
    value.cards = [0, 1].map((position) => ({
      id: `long-${position}`,
      position,
      type: 'PHOTO_TEXT' as const,
      payload: { imageUrl: photo, imageMeta: portrait, text: long },
    }));
    open(value);
    await settle();
    for (let card = 0; card < value.cards.length; card += 1) {
      await tap();
      // The postcard both times: a second long message does not move to a tighter composition.
      expect(document.querySelector('.cp.a10')).not.toBeNull();
      expect(screen.getByText(long)).toHaveClass('msg', 'kd-long');
    }
  });

  it('holds the way forward at a trivia until it is solved', async () => {
    open();
    await settle();
    await tap();
    await tap();
    expect(screen.getByRole('heading', { name: 'Where did we meet?' })).toBeInTheDocument();
    expect(stage()).toHaveClass('ta', 'v0');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    await tap();
    await key('ArrowRight');
    expect(screen.getByRole('heading', { name: 'Where did we meet?' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Paris' }));
    expect(stage()).toHaveClass('hasno');
    expect(screen.getByRole('button', { name: 'Paris' })).toBeDisabled();
    expect(screen.getByText('Not quite. Try again.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lisbon' }));
    expect(stage()).toHaveClass('won');
    expect(screen.getByText('Row 7!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();

    // Left and found again: it is still solved.
    await key('ArrowLeft');
    await key('ArrowRight');
    expect(stage()).toHaveClass('won');
    expect(screen.getByRole('button', { name: 'Lisbon' })).toHaveAttribute('aria-pressed', 'true');
  });

  async function toSurprise(value: PublicGift) {
    open(value);
    await settle();
    await tap();
    await tap();
    fireEvent.click(screen.getByRole('button', { name: 'Lisbon' }));
    await tap();
  }

  it('keeps a stray tap from leaving the surprise, opens the box in three, then ends', async () => {
    await toSurprise(gift({ watermark: true }));
    expect(stage()).toHaveClass('xm-box', 'nf');
    expect(screen.getByText('Tap the box to open it')).toBeInTheDocument();
    await tap();
    await key('ArrowRight');
    expect(stage()).toHaveClass('xm-box');

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    const box = screen.getByRole('button', { name: 'Open the gift box, tap three times' });
    fireEvent.click(box);
    expect(stage()).toHaveClass('s1', 'tk');
    expect(screen.getByText('The bow is undone · tap again')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(stage()).not.toHaveClass('tk');
    fireEvent.click(box);
    fireEvent.click(box);
    expect(stage()).toHaveClass('s1', 's2', 's3');
    expect(stage()).not.toHaveClass('done');
    await act(() => vi.advanceTimersByTimeAsync(800));
    expect(stage()).toHaveClass('done');
    expect(screen.getByRole('heading', { name: 'We are going to Lisbon' })).toBeInTheDocument();
    expect(screen.getByText('14 March')).toBeInTheDocument();
    // Said to a screen reader when it comes out, and not before.
    expect(screen.getByRole('status')).toHaveTextContent(
      'We are going to Lisbon. 14 March. Pack light.',
    );
    // A fourth tap changes nothing.
    fireEvent.click(box);
    expect(stage()).not.toHaveClass('s4');

    await tap();
    expect(screen.getByRole('heading', { name: 'With love, Sarah' })).toBeInTheDocument();
    expect(screen.getByText('Made with care by Juan.')).toBeInTheDocument();
    expect(screen.getByTestId('watermark')).toHaveTextContent('Created with kardoo.me');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    // Back to the surprise from the end: wrapped again, but it holds nobody any more.
    await key('ArrowLeft');
    expect(stage()).toHaveClass('xm-box');
    expect(stage()).not.toHaveClass('done');
    await tap();
    expect(screen.getByRole('heading', { name: 'With love, Sarah' })).toBeInTheDocument();

    // Lived again from the start, it holds once more until it is opened.
    fireEvent.click(screen.getByRole('button', { name: 'Watch again' }));
    await settle();
    expect(screen.getByText('Tap to begin')).toBeInTheDocument();
    await tap();
    await tap();
    fireEvent.click(screen.getByRole('button', { name: 'Lisbon' }));
    await tap();
    expect(stage()).toHaveClass('xm-box');
    await tap();
    expect(stage()).toHaveClass('xm-box');
  });

  it('does not take the end of a gesture for a tap', async () => {
    await toSurprise(gift({ reveal: { ...gift().reveal, template: 'BASIC' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the envelope' }));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(stage()).toHaveClass('xm-env', 'done');
    // A finger that went down on the envelope and comes up on the bare stage.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Open the envelope' }));
    fireEvent.click(stage());
    await settle();
    expect(stage()).toHaveClass('xm-env');
    // Nor is a drag across the bare stage, such as scratching on after the surface has given way.
    fireEvent.pointerDown(stage(), { clientX: 40, clientY: 300 });
    fireEvent.click(stage(), { clientX: 340, clientY: 300 });
    await settle();
    expect(stage()).toHaveClass('xm-env');
    // A tap that begins on the stage does go on, even if the finger slips a little.
    fireEvent.pointerDown(stage(), { clientX: 300, clientY: 300 });
    fireEvent.click(stage(), { clientX: 304, clientY: 303 });
    await settle();
    expect(screen.getByRole('heading', { name: 'With love, Sarah' })).toBeInTheDocument();
  });

  it('forgets a press the browser took back, so the next tap is not taken for a drag', async () => {
    await toSurprise(gift({ reveal: { ...gift().reveal, template: 'BASIC' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the envelope' }));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    // A press that turned into a scroll, then a click that brings no press of its own (as assistive
    // technology may send).
    fireEvent.pointerDown(stage(), { clientX: 40, clientY: 300 });
    fireEvent.pointerCancel(stage());
    fireEvent.click(stage(), { clientX: 340, clientY: 300 });
    await settle();
    expect(screen.getByRole('heading', { name: 'With love, Sarah' })).toBeInTheDocument();
  });

  it.each<[RevealTemplate, string]>([
    ['BASIC', 'xm-env'],
    ['SCRATCH_CARD', 'xm-scr'],
    ['TICKET', 'xm-pass'],
  ])(
    'shows the %s surprise at once to whoever asks, and wraps it again',
    async (template, kind) => {
      await toSurprise(gift({ reveal: { ...gift().reveal, template, imageUrl: photo } }));
      expect(stage()).toHaveClass(kind);
      expect(stage()).not.toHaveClass('nf', 'done');
      fireEvent.click(screen.getByRole('button', { name: 'Show me the surprise' }));
      await act(() => vi.advanceTimersByTimeAsync(200));
      expect(stage()).toHaveClass('done');
      expect(document.querySelector('.xp img')).toHaveAttribute('src', photo);
      fireEvent.click(screen.getByRole('button', { name: 'Wrap it again' }));
      expect(stage()).not.toHaveClass('done', 's1');
    },
  );

  it('spells the destination on the boarding pass once the stub is torn', async () => {
    await toSurprise(gift({ reveal: { ...gift().reveal, template: 'TICKET' } }));
    expect(screen.getByRole('img', { name: 'Destination hidden' })).toHaveTextContent('??????');
    expect(screen.getByText('Passenger · Sarah')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tear off the stub/i }));
    expect(stage()).toHaveClass('s1');
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(stage()).toHaveClass('s3', 'done');
    expect(screen.getByRole('img', { name: 'Destination: LISBON' })).toHaveTextContent('LISBON');
  });

  it('plays a voice note only when asked, and stops it on leaving', async () => {
    const played: string[] = [];
    class FakeAudio extends EventTarget {
      preload = '';
      currentTime = 0;
      duration = 12;
      ended = false;
      constructor(public src: string) {
        super();
      }
      play() {
        played.push('play');
        return Promise.resolve();
      }
      pause() {
        played.push('pause');
        this.dispatchEvent(new Event('pause'));
      }
    }
    vi.stubGlobal('Audio', FakeAudio);
    const value = gift();
    value.cards[0] = {
      id: 'voice',
      position: 0,
      type: 'AUDIO_NOTE',
      payload: {
        audioUrl: 'https://media.test/gifts/g/voice.m4a',
        // Loud from its first instant, so the signals rise as soon as it plays.
        voiceCurve: { rate: 20, levels: 'zzzzzzzz' },
        imageUrl: null,
        imageMeta: null,
        caption: 'Recorded in the car',
      },
    };
    open(value);
    await settle();
    await tap();
    expect(stage()).toHaveClass('st-idle', 'nf');
    expect(played).not.toContain('play');
    expect(screen.getByText('Recorded in the car')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(stage()).toHaveClass('st-play');
    expect(played).toContain('play');
    fireEvent.click(screen.getByRole('button', { name: 'Pause voice note' }));
    expect(stage()).toHaveClass('st-pause');
    // Paused, the rays stay where they were; resuming goes on from there.
    const read = (name: string) => Number(stage().style.getPropertyValue(name));
    const turned = read('--rot');
    const slow = read('--a3');
    expect(turned).toBeGreaterThan(0);
    expect(slow).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    // The same few frames again. Starting over from rest they would only reach where they were;
    // going on from there, the rays have turned further and the slow signal has kept rising.
    expect(read('--rot')).toBeGreaterThan(turned);
    expect(read('--a3')).toBeGreaterThan(slow);
    const before = played.filter((what) => what === 'pause').length;
    await tap();
    expect(played.filter((what) => what === 'pause').length).toBeGreaterThan(before);
  });
});

describe('a gift in Cuaderno de Invierno', () => {
  function openWinter(value: PublicGift) {
    return render(<WinterNotebookExperience gift={value} labels={englishLabels(value)} />);
  }
  const winter = (overrides: Partial<PublicGift> = {}) =>
    gift({ artDirection: 'WINTER_NOTEBOOK', ...overrides });

  it('opens on its tag, in the look of the direction, with the words of its stylesheets translated', async () => {
    openWinter(winter());
    expect(stage()).toHaveClass('stage', 'th-b', 'on');
    expect(stage().closest('.kd')).toHaveAttribute('data-kardoo-theme', 'winter-notebook');
    expect(document.querySelector('.cp.b0.kraft')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('For Sarah');
    expect(document.querySelector('.b0-st')).toHaveTextContent('Madeby hand');
    expect(stage().style.getPropertyValue('--kd-for-you')).toBe('"for you"');
    expect(stage().style.getPropertyValue('--kd-yes')).toBe('"YES"');
    expect(stage().style.getPropertyValue('--kd-no')).toBe('"NO"');
  });

  it('shows a close-up in the polaroid, its message written letter by letter and read as one sentence', async () => {
    openWinter(winter());
    await settle();
    await tap();
    expect(document.querySelector('.cp.b1 .pola .ph.popf img')).toHaveAttribute('src', photo);
    // The sentence is in the page once, whole; the letters are for the eye.
    const sentence = screen.getByText('Remember this day?');
    expect(sentence).toHaveClass('kd-sr');
    const message = sentence.parentElement!;
    expect(message).toHaveClass('msg', 'lt');
    expect(message).not.toHaveAttribute('aria-label');
    const letters = [...message.querySelectorAll('.ch')];
    expect(letters.map((letter) => letter.textContent).join('')).toBe('Remember this day?');
    expect(letters.every((letter) => letter.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect((letters[0] as HTMLElement).style.animationDelay).toBe('1s');
    expect((letters[1] as HTMLElement).style.animationDelay).toBe('1.028s');
  });

  it('keeps the line breaks and the emoji a creator wrote, letter by letter', async () => {
    const value = winter();
    value.cards[0] = {
      id: 'photo',
      position: 0,
      type: 'PHOTO_TEXT',
      payload: { imageUrl: photo, imageMeta: portrait, text: 'Te quiero ❤️\nSiempre 👨‍👩‍👧' },
    };
    openWinter(value);
    await settle();
    await tap();
    const message = document.querySelector('.cp.b1 .msg.lt')!;
    // One break where the creator made one; each emoji in one piece.
    expect(message.querySelectorAll('br')).toHaveLength(1);
    const letters = [...message.querySelectorAll('.ch')].map((letter) => letter.textContent);
    expect(letters).toContain('❤️');
    expect(letters).toContain('👨‍👩‍👧');
    expect(letters).not.toContain('\n');
    expect(message.querySelector('.kd-sr')).toHaveTextContent('Te quiero ❤️ Siempre 👨‍👩‍👧');
  });

  it('steps the titles down for long names', async () => {
    const value = winter({
      recipientName: 'María de los Ángeles Fernández-Villa',
      senderName: 'Juan',
    });
    openWinter(value);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('kd-title-s');
  });

  it('writes a card without a photo by hand on the postcard, greeting, lines and signature', async () => {
    const value = winter();
    value.cards[0] = {
      id: 'text',
      position: 0,
      type: 'PHOTO_TEXT',
      payload: { imageUrl: null, imageMeta: null, text: 'No photo of that day, but I remember.' },
    };
    openWinter(value);
    await settle();
    await tap();
    expect(document.querySelector('.cp.b10')).toHaveClass('kd-nophoto');
    expect(document.querySelector('.b10-ph')).toBeNull();
    const lines = [...document.querySelectorAll('.b10-txt .hl')].map((line) => line.textContent);
    expect(lines[0]).toBe('For Sarah:');
    expect(lines.at(-1)).toBe('— Juan');
    expect(lines.slice(1, -1).join(' ')).toBe('No photo of that day, but I remember.');
    expect(screen.getByText('Postcard')).toBeInTheDocument();
  });

  it('writes a long postcard line after line, the signature last, and erases it all at once', async () => {
    const long = 'The longest message a card may carry, written by hand. '.repeat(5).trim();
    const value = winter();
    value.cards[0] = {
      id: 'text',
      position: 0,
      type: 'PHOTO_TEXT',
      payload: { imageUrl: null, imageMeta: null, text: long },
    };
    openWinter(value);
    await settle();
    await tap();
    const lines = [...document.querySelectorAll<HTMLElement>('.b10-txt .hl')];
    expect(lines.length).toBeGreaterThan(8);
    expect(lines.at(-1)).toHaveClass('b10-sig', 'kd-late');
    expect(lines.at(-1)).toHaveTextContent('— Juan');
    // The first six are timed by the stylesheet; each one after them a little later than the last.
    const delays = lines.map((line) => line.style.getPropertyValue('--kd-line-delay'));
    expect(delays.slice(0, 6)).toEqual(['', '', '', '', '', '']);
    const late = delays.slice(6).map(parseFloat);
    expect(late[0]).toBeCloseTo(2.68);
    expect(late).toEqual([...late].sort((a, b) => a - b));
    expect(new Set(late).size).toBe(late.length);
    // No delay is written on a line itself: that would outlive the rule that erases them on leaving.
    expect(lines.every((line) => line.style.animationDelay === '')).toBe(true);
  });

  it('plays its trivia on sticky notes and writes the right answer out', async () => {
    openWinter(winter());
    await settle();
    await tap();
    await tap();
    expect(stage()).toHaveClass('tb', 'v0');
    fireEvent.click(screen.getByRole('button', { name: 'Paris' }));
    expect(stage()).toHaveClass('hasno');
    fireEvent.click(screen.getByRole('button', { name: 'Lisbon' }));
    expect(stage()).toHaveClass('won');
    const written = screen.getByText('Row 7!').parentElement!;
    expect(written).toHaveAttribute('aria-live', 'polite');
    expect([...written.querySelectorAll('.ch')].map((letter) => letter.textContent).join('')).toBe(
      'Row 7!',
    );
  });

  it('writes the recipient on the letter of the envelope and ends on its own closing screen', async () => {
    const value = winter({ watermark: true, reveal: { ...gift().reveal, template: 'BASIC' } });
    openWinter(value);
    await settle();
    await tap();
    await tap();
    fireEvent.click(screen.getByRole('button', { name: 'Lisbon' }));
    await tap();
    expect(stage()).toHaveClass('xm-env');
    expect(document.querySelector('.xe-card')).toHaveTextContent('Sarah:');
    fireEvent.click(screen.getByRole('button', { name: 'Open the envelope' }));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(stage()).toHaveClass('done');
    await tap();
    expect(document.querySelector('.fin.kraft')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'With love, Sarah' })).toBeInTheDocument();
    expect(screen.getByTestId('watermark')).toHaveTextContent('Created with kardoo.me');
  });

  it('writes the voice on its sheet while it plays', async () => {
    class FakeAudio extends EventTarget {
      preload = '';
      currentTime = 0;
      duration = 4;
      ended = false;
      play() {
        this.currentTime = 1;
        return Promise.resolve();
      }
      pause() {
        this.dispatchEvent(new Event('pause'));
      }
    }
    vi.stubGlobal('Audio', FakeAudio);
    const value = winter();
    value.cards[0] = {
      id: 'voice',
      position: 0,
      type: 'AUDIO_NOTE',
      payload: {
        audioUrl: 'https://media.test/gifts/g/voice.m4a',
        voiceCurve: { rate: 20, levels: 'z'.repeat(80) },
        imageUrl: null,
        imageMeta: null,
        caption: 'For when you miss me',
      },
    };
    openWinter(value);
    await settle();
    await tap();
    expect(stage()).toHaveClass('st-idle', 'nf');
    expect(document.querySelector('.wb .lbl')).toHaveTextContent('For when you miss me');
    // At rest nothing is written: only the dashes that wait.
    expect(document.querySelector('.wl')).toHaveAttribute('d', '');
    fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }));
    await act(() => vi.advanceTimersByTimeAsync(80));
    // A quarter of the way in: the stroke being written and the ten before it, twenty-nine waiting.
    expect(document.querySelector('.wl')?.getAttribute('d')?.match(/M/g)).toHaveLength(11);
    expect(document.querySelector('.wl2')?.getAttribute('d')?.match(/M/g)).toHaveLength(29);
  });
});

describe('how much room a text asks for', () => {
  it('counts a line for each break, however short the lines are', () => {
    expect(weightOf('Remember this day?')).toBe(18);
    expect(weightOf('a\nb')).toBe(3 + 36);
    // A poem of sixteen short lines asks for more than any caption does.
    const poem = Array.from({ length: 16 }, (_, line) => `Line ${line + 1}`).join('\n');
    expect(weightOf(poem)).toBeGreaterThan(280);
  });
});

describe('GiftExperience', () => {
  it.each([
    ['PAPER_CUT', 'th-a', 'paper-cut'],
    ['WINTER_NOTEBOOK', 'th-b', 'winter-notebook'],
    ['MIDNIGHT_POST', 'th-c', 'midnight-post'],
  ] as const)(
    'shows a %s gift on the stage, in its own look',
    async (artDirection, theme, name) => {
      vi.useRealTimers();
      const value = gift({ artDirection });
      render(<GiftExperience gift={value} labels={englishLabels(value)} />);
      // Each direction is loaded on its own.
      const shown = await screen.findByTestId('stage');
      expect(shown).toHaveClass(theme);
      expect(shown.closest('.kd')).toHaveAttribute('data-kardoo-theme', name);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('For Sarah');
    },
  );
});

describe('a gift in Correo de Medianoche', () => {
  function openMidnight(value: PublicGift) {
    return render(<MidnightPostExperience gift={value} labels={englishLabels(value)} />);
  }
  const midnight = (overrides: Partial<PublicGift> = {}) =>
    gift({ artDirection: 'MIDNIGHT_POST', ...overrides });

  it('opens on its seal and shows a close-up in the arch among rays', async () => {
    openMidnight(midnight());
    expect(stage()).toHaveClass('stage', 'th-c', 'on');
    expect(document.querySelector('.cp.c0 .c0-seal')).not.toBeNull();
    await settle();
    await tap();
    expect(document.querySelector('.cp.c1c .ph.popf.arch img')).toHaveAttribute('src', photo);
    expect(screen.getByText('Remember this day?')).toHaveAttribute('data-kd-fit', '');
  });

  it('shows a card without a photo as the midnight postcard without its photo', async () => {
    const value = midnight();
    value.cards[0] = {
      id: 'text',
      position: 0,
      type: 'PHOTO_TEXT',
      payload: { imageUrl: null, imageMeta: null, text: 'No photo of that day.' },
    };
    openMidnight(value);
    await settle();
    await tap();
    expect(document.querySelector('.cp.c10c')).toHaveClass('kd-nophoto');
    expect(document.querySelector('.c10-phw')).toBeNull();
    expect(document.querySelector('.c10-ttl')).toHaveTextContent('For Sarah');
    expect(document.querySelector('.c10-pm')).toHaveTextContent('No. 1');
  });

  it('plays its trivia on wax-seal cards and names the boarding pass its own way', async () => {
    const value = midnight({ reveal: { ...gift().reveal, template: 'TICKET' } });
    openMidnight(value);
    await settle();
    await tap();
    await tap();
    expect(stage()).toHaveClass('tc', 'v1');
    fireEvent.click(screen.getByRole('button', { name: 'Lisbon' }));
    expect(stage()).toHaveClass('won');
    expect(screen.getByText('Row 7!')).toBeInTheDocument();
    await tap();
    expect(stage()).toHaveClass('xm-pass');
    expect(screen.getByText('NIGHT PASSAGE')).toBeInTheDocument();
    expect(document.querySelector('.xs .rrays')).not.toBeNull();
  });

  it('draws its constellation for a voice note and ends on its seal', async () => {
    class FakeAudio extends EventTarget {
      preload = '';
      currentTime = 0;
      duration = 4;
      ended = false;
      play() {
        return Promise.resolve();
      }
      pause() {
        this.dispatchEvent(new Event('pause'));
      }
    }
    vi.stubGlobal('Audio', FakeAudio);
    const value = midnight({ watermark: true });
    value.cards = [
      {
        id: 'voice',
        position: 0,
        type: 'AUDIO_NOTE',
        payload: {
          audioUrl: 'https://media.test/gifts/g/voice.m4a',
          voiceCurve: { rate: 20, levels: 'zzzzzzzz' },
          imageUrl: photo,
          imageMeta: portrait,
          caption: 'Listen with your eyes closed.',
        },
      },
    ];
    openMidnight(value);
    await settle();
    await tap();
    expect(stage()).toHaveClass('st-idle');
    expect(stage()).not.toHaveClass('nf');
    expect(document.querySelectorAll('.wc .csvg .stx')).toHaveLength(9);
    expect(document.querySelector('.wc .hub .vph img')).toHaveAttribute('src', photo);
    fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }));
    await act(() => vi.advanceTimersByTimeAsync(50));
    expect(stage()).toHaveClass('st-play');
    expect(Number(stage().style.getPropertyValue('--a'))).toBeGreaterThan(0);

    await tap();
    fireEvent.click(screen.getByRole('button', { name: 'Open the gift box, tap three times' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the gift box, tap three times' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the gift box, tap three times' }));
    await act(() => vi.advanceTimersByTimeAsync(900));
    await tap();
    expect(document.querySelector('.fin .c0-seal')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'With love, Sarah' })).toBeInTheDocument();
    expect(screen.getByTestId('watermark')).toBeInTheDocument();
  });
});
