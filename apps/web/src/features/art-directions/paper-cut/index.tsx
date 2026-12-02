import type { CSSProperties } from 'react';
import type {
  CoverProps,
  DirectionKit,
  EndProps,
  PhotoProps,
  TriviaProps,
  VoiceProps,
} from '../kit';
// The order of the prototype pages (k, a, s, v), which the rules rely on: where two of them are
// equally specific the later stylesheet wins. This module is the first to import them for a gift
// in this direction, so this is the order they reach the page in.
import '../shared/tokens.css';
import '../shared/aliases.css';
import '../shared/motion.css';
import './paper-cut.css';
import '../shared/surprises.css';
import '../shared/voice.css';
import '../shared/stage.css';
import './extras.css';
import { titleSize } from '../text';

/**
 * A · Papel Recortado. The markup is the prototype's (`A-Recorrido` and `Sorpresas`), class by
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

function Sun({ className }: { className: string }) {
  return (
    <div className={`abs k pp ${className}`} style={{ background: 'none' }}>
      <div
        className="br"
        style={{ width: '100%', height: '100%', borderRadius: '50%', background: 'var(--c3)' }}
      />
    </div>
  );
}

function Sprig() {
  return (
    <svg className="sprig swb" viewBox="0 0 100 125" aria-hidden="true">
      <rect x="48" y="50" width="4" height="74" />
      <ellipse cx="30" cy="62" rx="12" ry="30" transform="rotate(-28 30 62)" />
      <ellipse cx="70" cy="62" rx="12" ry="30" transform="rotate(28 70 62)" />
      <ellipse cx="50" cy="34" rx="11" ry="28" />
      <circle className="by" cx="42" cy="92" r="8" />
      <circle className="by" cx="60" cy="100" r="8" />
    </svg>
  );
}

/** The name set apart inside "For Ana", as the design does with an italic. */
function WithName({ text, name }: { text: string; name: string }) {
  const at = name ? text.indexOf(name) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <i>{name}</i>
      {text.slice(at + name.length)}
    </>
  );
}

function Cover({ eyebrow, forText, name, fromText, startText, onStart }: CoverProps) {
  return (
    <div className="cp a0">
      <Sun className="a0-sun" />
      <div className="abs k up d1 arch a0-arch" />
      <div className="abs k pp d3 a0-st">
        <div className="star sp" />
      </div>
      <p className="k d3 eye">{eyebrow}</p>
      <h1 className={`k d4 disp ${titleSize(forText)}`.trim()}>
        <WithName text={forText} name={name} />
      </h1>
      {fromText && <p className="k d5">{fromText}</p>}
      <p className="k d7 tap">{startText}</p>
      <button type="button" className="tapz" onClick={onStart} aria-label={startText} />
    </div>
  );
}

/** Messages longer than this step their type down (see extras.css). */
const LONG_MESSAGE = 150;
const messageClass = (text: string, extra: string) =>
  `msg k ${extra}${text.length > LONG_MESSAGE ? ' kd-long' : ''}`;

/** The arch. Without a subject cut-out the whole photo sits inside the frame. */
function Arch({ imageUrl, text, ribbon }: PhotoProps & { imageUrl: string }) {
  return (
    <div className="cp a1">
      <div className="fw pz" style={{ '--z': 7 } as CSSProperties}>
        <div className="abs pz" style={{ '--z': -5, inset: 0 } as CSSProperties}>
          <Sun className="a1-sun" />
        </div>
        <Photo src={imageUrl} className="k up d1 ph popf arch" />
        <div className="abs k lf n3 d4 rib">{ribbon}</div>
        <div className="abs k pp d5 a1-st">
          <div className="star tw" />
        </div>
        <div className="abs k pp d5 a1-sp">
          <Sprig />
        </div>
      </div>
      {text && (
        <p
          data-kd-fit=""
          className={messageClass(text, 'd6 pz')}
          style={{ '--z': 3 } as CSSProperties}
        >
          {text}
        </p>
      )}
    </div>
  );
}

/** Paper layers: the full photo seen through three cut sheets. */
function Layers({ imageUrl, text }: PhotoProps & { imageUrl: string }) {
  return (
    <div className="cp a2">
      <Photo src={imageUrl} className="ph full ken" />
      <div className="abs k zo a2-l a2-l1" />
      <div className="abs k zo d1 a2-l a2-l2" />
      <div className="abs k zo d2 a2-l a2-l3" />
      {text && (
        <p data-kd-fit="" className={messageClass(text, 'd5 a2-msg')}>
          {text}
        </p>
      )}
    </div>
  );
}

/** The postcard: a paper scene, and the photo as its scalloped stamp when there is one. */
function Postcard({
  imageUrl,
  text,
  postcardTitle,
  postcardName,
  postcardLine,
  stampCaption,
}: PhotoProps) {
  return (
    <div className={`cp a10${imageUrl ? '' : ' kd-nophoto'}`}>
      <div className="fw a10-fw pz" style={{ '--z': 6 } as CSSProperties}>
        <div className="abs k dn r2 sh a10-card">
          <div className="abs a10-scene">
            <div className="abs k up d2 a10-moon" />
            <div className="abs k lf d3 a10-h1" />
            <div className="abs k rt d4 a10-h2" />
            <div className="abs k pp d5 a10-t1" />
            <div className="abs k pp d5 a10-t2" />
            <div className="abs k up d5 a10-sn" />
          </div>
          <p className={`abs disp a10-ttl k d6 ${titleSize(postcardTitle)}`.trim()}>
            <WithName text={postcardTitle} name={postcardName} />
          </p>
          <i className="abs a10-ln k fd d7" />
          <span className="abs a10-no k fd d7">{postcardLine}</span>
        </div>
        {imageUrl && (
          <div className="abs stp a10-ph k d6">
            <Photo src={imageUrl} className="ph" />
            <span className="stp-cap">{stampCaption}</span>
          </div>
        )}
      </div>
      {text && (
        <p
          data-kd-fit=""
          className={messageClass(text, 'd7 pz')}
          style={{ '--z': 3 } as CSSProperties}
        >
          {text}
        </p>
      )}
      {[
        { left: 40 },
        { left: 130, animationDuration: '14s', animationDelay: '-5s' },
        { left: 230, animationDelay: '-8s' },
        { left: 320, animationDuration: '15s', animationDelay: '-2s' },
      ].map((style) => (
        <i key={style.left} className="snw" style={style} />
      ))}
    </div>
  );
}

function PhotoMemory(props: PhotoProps) {
  const { composition, imageUrl } = props;
  if (imageUrl && composition === 'arch') return <Arch {...props} imageUrl={imageUrl} />;
  if (imageUrl && composition === 'layers') return <Layers {...props} imageUrl={imageUrl} />;
  return <Postcard {...props} />;
}

const ICONS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  again: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
} as const;

/** The "paper sun": layers and stars that move with the voice (`--a`, `--a2`, `--a3`, `--rot`). */
function Voice({ status, onToggle, buttonLabel, time, caption, imageUrl }: VoiceProps) {
  const icon = status === 'play' ? ICONS.pause : status === 'end' ? ICONS.again : ICONS.play;
  return (
    <div className="vz wz wa">
      <div className="hub">
        <div className="k pp">
          <div className="lay ray react" />
        </div>
        <div className="k pp d1">
          <div className="lay l2 react" />
        </div>
        <div className="k pp d2">
          <div className="lay l1 react" />
        </div>
        {imageUrl && (
          <div className="k pp d3">
            <Photo src={imageUrl} className="ph vph" />
          </div>
        )}
      </div>
      <div className="abs k pp d4" style={{ left: 34, top: 130 }}>
        <div className="pst react">
          <div className="star" />
        </div>
      </div>
      <div className="abs k pp d5" style={{ left: 318, top: 170 }}>
        <div className="pst s2 react" style={{ width: 28, height: 28 }}>
          <div className="star" />
        </div>
      </div>
      <div className="abs k pp d5" style={{ left: 300, top: 480 }}>
        <div className="pst s3 react" style={{ width: 34, height: 34 }}>
          <div className="star" />
        </div>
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
        <p className="cap k fd d8" data-kd-fit="" data-kd-fit-margin="4">
          {caption}
        </p>
      )}
    </div>
  );
}

/** Trivia tiles: a wrong one falls, the right one stays and the rest leave. */
function Trivia({ question, options, wrong, solved, onPick, hint, successMessage }: TriviaProps) {
  return (
    <div className="tv">
      <div className="abs k pp tsun" />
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
            // A tile that fell cannot be chosen again; once solved none can.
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
        {solved !== null ? successMessage : ''}
      </p>
      {[1, 2, 3, 4, 5, 6, 7, 8].map((piece) => (
        <i key={piece} className={`cf b${piece}`} />
      ))}
    </div>
  );
}

function End({ title, fromText, replayLabel, onReplay, watermark }: EndProps) {
  return (
    <div className="fin">
      <div className="abs k pp a0-st" style={{ left: 160, top: 230 }}>
        <div className="star sp" />
      </div>
      <h2 className={`k d2 ${titleSize(title)}`.trim()}>{title}</h2>
      {fromText && <p className="k d3">{fromText}</p>}
      <button type="button" className="k d5" onClick={onReplay}>
        {replayLabel}
      </button>
      {watermark && <p className="k fd d7 kd-watermark">{watermark}</p>}
    </div>
  );
}

/** Gold card stock with die-cut stars, as painted by the `Sorpresas` board. */
function paintScratchSurface(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
) {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = '#D3AD77';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#77353D';
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 6; column += 1) {
      const x = 30 + column * 54 + (row % 2 ? 27 : 0);
      const y = 34 + row * 56;
      const k = 9;
      context.beginPath();
      context.moveTo(x, y - k);
      context.quadraticCurveTo(x, y, x + k, y);
      context.quadraticCurveTo(x, y, x, y + k);
      context.quadraticCurveTo(x, y, x - k, y);
      context.quadraticCurveTo(x, y, x, y - k);
      context.fill();
    }
  }
  context.font = '500 18px Outfit, system-ui, sans-serif';
  // The plate grows with its text: the design's fits "Rasca aquí".
  const plate = Math.max(140, Math.min(width - 40, context.measureText(label).width + 44));
  context.fillStyle = '#1D1326';
  context.fillRect((width - plate) / 2, 204, plate, 44);
  context.fillStyle = '#F6EBD6';
  context.textAlign = 'center';
  context.fillText(label, width / 2, 232);
}

export const paperCutKit: DirectionKit = {
  direction: 'PAPER_CUT',
  compositions: [
    {
      id: 'arch',
      shots: { closeUp: 1, medium: 0.8, wide: 0.3, group: 0.3, none: 0.4 },
      orientations: { portrait: 1, square: 0.7, landscape: 0.3 },
      maxText: 150,
      photo: 'required',
    },
    {
      id: 'layers',
      shots: { wide: 1, group: 0.9, none: 0.8, medium: 0.6, closeUp: 0.4 },
      orientations: { portrait: 0.8, square: 0.7, landscape: 0.6 },
      maxText: 110,
      photo: 'required',
    },
    {
      id: 'postcard',
      shots: { medium: 0.7, closeUp: 0.6, wide: 0.6, group: 0.6, none: 0.6 },
      orientations: { portrait: 0.6, square: 0.8, landscape: 0.7 },
      maxText: 280,
      photo: 'optional',
    },
  ],
  Cover,
  Photo: PhotoMemory,
  Voice,
  voiceClass: '',
  triviaClass: 'ta v0',
  Trivia,
  End,
  surprise: {
    Backdrop: () => (
      <div className="abs k pp rsunw">
        <div className="rsun" />
      </div>
    ),
    PrizePhoto: ({ imageUrl }) => (
      <div className="stp stp-wavy xpst">
        <Photo src={imageUrl} className="ph win-arch" />
      </div>
    ),
    paintScratchSurface,
    flakeColour: '#77353D',
    scratchLabel: 'here',
    ticketHeading: ({ ticketTitle }) => ticketTitle.toUpperCase(),
    letter: ({ fallback }) => fallback,
  },
};
