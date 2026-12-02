import type { CSSProperties } from 'react';
import type {
  CoverProps,
  DirectionKit,
  EndProps,
  PhotoProps,
  TriviaProps,
  VoiceProps,
} from '../kit';
// The order of the prototype pages (k, b, s, v), which the rules rely on: where two of them are
// equally specific the later stylesheet wins. This module is the first to import them for a gift
// in this direction, so this is the order they reach the page in.
import '../shared/tokens.css';
import '../shared/aliases.css';
import '../shared/motion.css';
import './winter-notebook.css';
import '../shared/surprises.css';
import '../shared/voice.css';
import '../shared/stage.css';
import './extras.css';
import { graphemes, titleSize } from '../text';

/**
 * B · Cuaderno de Invierno. The markup is the prototype's (`B-Recorrido` and `Sorpresas`), class by
 * class: the ported stylesheets draw and animate it. Only the content is real.
 */

/** User media comes from object storage, so `next/image` has nothing to optimise. */
function Photo({ src, className }: { src: string; className: string }) {
  return (
    <div className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} />
    </div>
  );
}

/** Seconds between two letters: quick, and never more than 1.6 s for the whole message. */
export function letterStep(length: number): number {
  return Math.min(0.028, 1.6 / Math.max(1, length));
}

/**
 * A message written letter by letter, starting `start` seconds after the memory comes on. The
 * letters are for the eye only; the sentence is there once, whole, for a screen reader (and for
 * anything else that reads the text of the page).
 */
function Letters({ text, start }: { text: string; start: number }) {
  const letters = graphemes(text);
  const step = letterStep(letters.length);
  return (
    <>
      <span className="kd-sr">{text}</span>
      {letters.map((letter, index) =>
        // A line the creator broke is broken here too.
        letter === '\n' || letter === '\r\n' ? (
          <br key={index} aria-hidden="true" />
        ) : (
          <span
            key={index}
            className="ch"
            aria-hidden="true"
            style={{ animationDelay: `${(start + index * step).toFixed(3)}s` }}
          >
            {letter}
          </span>
        ),
      )}
    </>
  );
}

/** Messages longer than this step their type down (see extras.css). */
const LONG_MESSAGE = 150;
const messageClass = (text: string, extra: string) =>
  `msg lt ${extra}${text.length > LONG_MESSAGE ? ' kd-long' : ''}`;

function HandmadeStamp({
  lines,
  style,
}: {
  lines: readonly [string, string];
  style?: CSSProperties;
}) {
  return (
    <div className="abs b0-st k d1" style={style}>
      <div className="br" style={{ textAlign: 'center' }}>
        {lines[0]}
        <br />
        {lines[1]}
      </div>
    </div>
  );
}

function Cover({ eyebrow, forText, fromText, startText, onStart, texts }: CoverProps) {
  return (
    <div className="cp b0 kraft">
      <div className="abs b0-hang k">
        <div className="abs b0-str" />
        <div className="abs b0-tag shd" />
        <div className="abs b0-hole" />
        <div className="abs b0-txt">
          <p className="eye k fd d5">{eyebrow}</p>
          <h1 className={`k hw d6 ${titleSize(forText)}`.trim()}>{forText}</h1>
          {fromText && <p className="from k fd d8">{fromText}</p>}
        </div>
        <div className="abs b0-st k d8">
          <div className="br" style={{ textAlign: 'center' }}>
            {texts.handmade[0]}
            <br />
            {texts.handmade[1]}
          </div>
        </div>
      </div>
      <p className="tap k fd d9">{startText}</p>
      <button type="button" className="tapz" onClick={onStart} aria-label={startText} />
    </div>
  );
}

/** The polaroid. Without a subject cut-out the whole photo sits inside it. */
function Polaroid({ imageUrl, text }: PhotoProps & { imageUrl: string }) {
  return (
    <div className="cp b1 kraft">
      <div className="fw pz" style={{ '--z': 6 } as CSSProperties}>
        <div className="abs lined shd b1-led k dn n6" />
        <div className="pola k dn d1 r2">
          <div className="rel">
            <Photo src={imageUrl} className="ph popf" />
          </div>
          <div className="tape k d4 t1" />
        </div>
        <div className="tape red k ta-r d4 t2" />
        <svg className="abs b1-arr wipeu" viewBox="0 0 80 100" aria-hidden="true">
          <path className="pen" d="M6 10C50 6 66 40 52 90M52 90l-14-14M52 90l12-16" />
        </svg>
      </div>
      {text && (
        <p
          className={messageClass(text, 'k d6 pz')}
          data-kd-fit=""
          style={{ '--z': 2 } as CSSProperties}
        >
          <Letters text={text} start={1} />
        </p>
      )}
    </div>
  );
}

/** The torn window: the full photo seen through a hole in the card, with a label under it. */
function TornWindow({ imageUrl, text }: PhotoProps & { imageUrl: string }) {
  return (
    <div className="cp b4">
      <Photo src={imageUrl} className="ph full k" />
      <div className="abs k b4-hole" />
      {text && (
        <div className="b4-lab shd k up d5 pz" style={{ '--z': 3 } as CSSProperties}>
          <p className={messageClass(text, '')} data-kd-fit="">
            <Letters text={text} start={1.3} />
          </p>
        </div>
      )}
    </div>
  );
}

/** Sizes the postcard can be written in, and how many letters of each fit in a line of 100 px. */
const HANDWRITING = [
  { className: '', perHundred: 10.2, lines: 6 },
  { className: 'kd-hw-m', perHundred: 12.8, lines: 9 },
  { className: 'kd-hw-s', perHundred: 16, lines: 13 },
] as const;
/** Width of the written part of the postcard, in stage pixels: its left half. */
const WRITING_WIDTH = 176;

/**
 * Breaks a text into lines of at most `width` letters, at its spaces. A line the creator broke
 * stays broken there.
 */
export function handwrittenLines(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > width) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * How a postcard is written: at the size of the design when it all fits in the lines the design
 * has, smaller when it does not. The greeting and the signature are wrapped like the message, so
 * a long name takes the lines it needs instead of running out of the card.
 */
export function handwriting(
  greeting: string,
  text: string,
  signature: string,
): { className: string; lines: string[]; signature: string[] } {
  const write = (size: (typeof HANDWRITING)[number]) => {
    const width = Math.floor((WRITING_WIDTH / 100) * size.perHundred);
    return {
      className: size.className,
      lines: [...handwrittenLines(greeting, width), ...handwrittenLines(text, width)],
      // The signature is written larger than the message (six fifths of it).
      signature: handwrittenLines(signature, Math.floor((width * 5) / 6)),
    };
  };
  for (const size of HANDWRITING) {
    const written = write(size);
    if (written.lines.length + written.signature.length <= size.lines) return written;
  }
  return write(HANDWRITING[HANDWRITING.length - 1]!);
}

/** Lines of the postcard whose moment the shared stylesheet sets itself (`.hl:nth-child`). */
const TIMED_LINES = 6;
/** When line number `index` (from 0) starts being written: 1 s, then one every 0.28 s. */
export function lineDelay(index: number): number {
  return 1 + index * 0.28;
}

/** The handwritten postcard, and the photo as its perforated stamp when there is one. */
function Postcard({ imageUrl, text, postcardTitle, texts }: PhotoProps) {
  const written = handwriting(`${postcardTitle}:`, text, texts.signature);
  const lines = [...written.lines, ...written.signature];
  const signed = written.lines.length;
  return (
    <div className={`cp b10${imageUrl ? '' : ' kd-nophoto'}`}>
      <div className="fw b10-fw pz" style={{ '--z': 6 } as CSSProperties}>
        <div className="abs k up n2 shd b10-card">
          <span className="abs mono b10-h">{texts.postcardHeading}</span>
          <i className="abs b10-div" />
          <p className={`abs hand b10-txt ${written.className}`.trim()} data-kd-fit=".b10-card">
            {lines.map((line, index) => (
              <span
                key={index}
                className={[
                  'hl',
                  index >= signed ? 'b10-sig' : '',
                  index >= TIMED_LINES ? 'kd-late' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                // The design times its first lines in the stylesheet; the ones after them follow
                // at the same pace. As a custom property, not as the delay itself, so that the
                // rule that erases every line at once on leaving still wins.
                style={
                  index >= TIMED_LINES
                    ? ({ '--kd-line-delay': `${lineDelay(index).toFixed(2)}s` } as CSSProperties)
                    : undefined
                }
              >
                {line}
              </span>
            ))}
          </p>
          <div className="abs k d5 b10-st">
            <i />
          </div>
          <svg className="abs b10-pm" viewBox="0 0 120 66" aria-hidden="true">
            <path
              className="pen dr"
              style={{ animationDelay: '1.3s' }}
              d="M58 33a26 26 0 1 1-52 0a26 26 0 1 1 52 0M62 20c8-6 12 6 20 0s12 6 20 0s8 4 14 0M62 33c8-6 12 6 20 0s12 6 20 0s8 4 14 0M62 46c8-6 12 6 20 0s12 6 20 0s8 4 14 0"
            />
          </svg>
        </div>
        {imageUrl && (
          <div className="abs stp stp-perf b10-ph k dn d2">
            <Photo src={imageUrl} className="ph" />
            <span className="stp-cap">{texts.postStamp}</span>
          </div>
        )}
        <div className="tape k ta-l d3 b10-tp" />
      </div>
    </div>
  );
}

function PhotoMemory(props: PhotoProps) {
  const { composition, imageUrl } = props;
  if (imageUrl && composition === 'polaroid') return <Polaroid {...props} imageUrl={imageUrl} />;
  if (imageUrl && composition === 'window') return <TornWindow {...props} imageUrl={imageUrl} />;
  return <Postcard {...props} />;
}

const ICONS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  again: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
} as const;

/** "Ink strokes": the voice is written on a sheet, one stroke per stretch, as tall as it is loud. */
function Voice({ status, onToggle, buttonLabel, time, caption, imageUrl }: VoiceProps) {
  const icon = status === 'play' ? ICONS.pause : status === 'end' ? ICONS.again : ICONS.play;
  return (
    <div className="vz wz wb">
      <div className="sheet k dn" style={{ '--t': 'rotate(-1deg)' } as CSSProperties}>
        {/* The caption is read once, below; here it is the heading of the sheet, for the eye. */}
        <span className="lbl" aria-hidden="true">
          {caption}
        </span>
        {imageUrl && (
          <div className="abs k dn d2" style={{ right: -18, top: -36, width: 124 }}>
            <div className="vph pola react">
              <Photo src={imageUrl} className="ph" />
            </div>
          </div>
        )}
        <div className="tape tp k ta-l d3" />
        <div className="doo react" style={{ left: 250, top: 300 }}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 27C8 21 3 16 3 10a6 6 0 0 1 11-3l2 2 2-2a6 6 0 0 1 11 3c0 6-5 11-13 17z" />
          </svg>
        </div>
        <div className="doo react" style={{ left: 40, top: 330, width: 26, height: 26 }}>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 3l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" />
          </svg>
        </div>
        <svg className="wsvg" viewBox="0 0 290 200" aria-hidden="true">
          <path className="pen2 wl2" d="" />
          <path className="pen wl" d="" />
        </svg>
      </div>
      <button type="button" className="play k fd d6" onClick={onToggle} aria-label={buttonLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={icon} />
        </svg>
      </button>
      <div className="prog k fd d7">
        <i />
      </div>
      <div className="time k fd d7">{time}</div>
      {caption && (
        <p className="cap k fd d8" data-kd-fit="" data-kd-fit-margin="0">
          {caption}
        </p>
      )}
    </div>
  );
}

/** Stretches the voice is written in, from left to right. */
const STROKES = 40;

/** What has been written of each voice note so far, kept with the stage it is drawn on. */
const written = new WeakMap<HTMLElement, { levels: number[]; progress: number }>();

/**
 * The two paths of the written voice at a moment of the playback: the strokes already written,
 * each as tall as the voice was loudest in its stretch, and the dashes still waiting. Pure.
 */
export function voiceStrokes(levels: readonly number[], progress: number): [string, string] {
  const current = Math.min(STROKES - 1, Math.floor(progress * STROKES));
  let ink = '';
  let waiting = '';
  for (let stroke = 0; stroke < STROKES; stroke += 1) {
    const x = 4 + (stroke * 282) / (STROKES - 1);
    if (progress > 0 && stroke <= current) {
      const height = 3 + (levels[stroke] ?? 0) * 74;
      const lean = ((stroke % 3) - 1) * 0.9;
      ink += `M${x.toFixed(1)},${(100 - height).toFixed(1)}L${(x + lean).toFixed(1)},${(100 + height * 0.82).toFixed(1)}`;
    } else {
      waiting += `M${x.toFixed(1)},98L${x.toFixed(1)},102`;
    }
  }
  return [ink, waiting];
}

/** Writes the voice on the sheet: called on every frame with its level and how far it has played. */
function onVoiceFrame(stage: HTMLElement, level: number, progress: number) {
  const ink = stage.querySelector('.wl');
  if (!ink) return;
  let sheet = written.get(stage);
  // A note that starts over, or goes back, is written again from a clean sheet.
  if (!sheet || progress <= 0 || progress < sheet.progress - 0.02) {
    sheet = { levels: [], progress: 0 };
    written.set(stage, sheet);
  }
  sheet.progress = progress;
  if (progress > 0) {
    const current = Math.min(STROKES - 1, Math.floor(progress * STROKES));
    sheet.levels[current] = Math.max(sheet.levels[current] ?? 0, level);
  }
  const [inkPath, waitingPath] = voiceStrokes(sheet.levels, progress);
  ink.setAttribute('d', inkPath);
  stage.querySelector('.wl2')?.setAttribute('d', waitingPath);
}

/** Sticky notes: a wrong one is crossed out, the right one is underlined and its message written. */
function Trivia({ question, options, wrong, solved, onPick, hint, successMessage }: TriviaProps) {
  return (
    <div className="tv">
      <h1 className="q k" data-kd-fit="">
        {question}
      </h1>
      <div className="answers" data-kd-fit="">
        {options.map((option, index) => (
          <button
            key={index}
            type="button"
            className={`ans${wrong.has(index) ? ' no' : ''}${solved === index ? ' si' : ''}`}
            style={{ '--i': index } as CSSProperties}
            onClick={() => onPick(index)}
            disabled={wrong.has(index) || (solved !== null && solved !== index)}
            aria-pressed={solved === index}
          >
            <span className="fr">{option}</span>
            <span className="bk" />
          </button>
        ))}
      </div>
      <p className="hint" aria-live="polite">
        {wrong.size > 0 && solved === null ? hint : ''}
      </p>
      <p className="okmsg" aria-live="polite" data-kd-fit="">
        {solved !== null && <Letters text={successMessage} start={0.7} />}
      </p>
      {[1, 2, 3, 4, 5, 6, 7, 8].map((piece) => (
        <i key={piece} className={`cf b${piece}`} />
      ))}
    </div>
  );
}

function End({ title, fromText, replayLabel, onReplay, watermark, texts }: EndProps) {
  return (
    <div className="fin kraft">
      <HandmadeStamp lines={texts.handmade} style={{ left: 150, top: 200 }} />
      <h2 className={`k d2 ${titleSize(title)}`.trim()}>{title}</h2>
      {fromText && <p className="k d3">{fromText}</p>}
      <button type="button" className="k d5" onClick={onReplay}>
        {replayLabel}
      </button>
      {watermark && <p className="k fd d7 kd-watermark">{watermark}</p>}
    </div>
  );
}

/** Pencil graphite over paper, as painted by the `Sorpresas` board. */
function paintScratchSurface(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
) {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = '#6B6470';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#4B3F57';
  context.lineWidth = 2;
  for (let x = -height; x < width; x += 9) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + height + (x % 27), height);
    context.stroke();
  }
  context.strokeStyle = 'rgba(255,253,248,.22)';
  context.lineWidth = 1;
  for (let x = 0; x < width + height; x += 13) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x - height, height);
    context.stroke();
  }
  context.fillStyle = '#FFFDF8';
  context.font = '600 34px Caveat, cursive';
  context.textAlign = 'center';
  context.fillText(label, width / 2, 240, width - 24);
}

export const winterNotebookKit: DirectionKit = {
  direction: 'WINTER_NOTEBOOK',
  compositions: [
    {
      id: 'polaroid',
      shots: { closeUp: 1, medium: 0.8, wide: 0.3, group: 0.4, none: 0.5 },
      orientations: { portrait: 1, square: 0.8, landscape: 0.4 },
      maxText: 280,
      photo: 'required',
    },
    {
      id: 'window',
      shots: { wide: 1, group: 0.9, none: 0.8, medium: 0.6, closeUp: 0.4 },
      orientations: { portrait: 0.8, square: 0.7, landscape: 0.6 },
      maxText: 110,
      photo: 'required',
    },
    {
      id: 'postcard',
      shots: { medium: 0.7, closeUp: 0.6, wide: 0.6, group: 0.6, none: 0.6 },
      orientations: { portrait: 0.6, square: 0.8, landscape: 0.7 },
      // Written by hand beside its stamp: more than this and the handwriting gets too small.
      maxText: 120,
      photo: 'optional',
    },
  ],
  Cover,
  Photo: PhotoMemory,
  Voice,
  voiceClass: '',
  onVoiceFrame,
  triviaClass: 'tb v0',
  Trivia,
  End,
  surprise: {
    Backdrop: () => null,
    PrizePhoto: ({ imageUrl }) => <Photo src={imageUrl} className="ph xpph" />,
    paintScratchSurface,
    scratchLabel: 'hand',
    flakeColour: '#4B3F57',
    ticketHeading: ({ ticketOneWay }) => ticketOneWay.toUpperCase(),
    letter: ({ name, fallback }) => (name ? `${name}:` : fallback),
  },
};
