import type { CSSProperties } from 'react';
import type {
  CoverProps,
  DirectionKit,
  EndProps,
  PhotoProps,
  TriviaProps,
  VoiceProps,
} from '../kit';
// The order of the prototype pages (k, c, s, v), which the rules rely on: where two of them are
// equally specific the later stylesheet wins. This module is the first to import them for a gift
// in this direction, so this is the order they reach the page in.
import '../shared/tokens.css';
import '../shared/aliases.css';
import '../shared/motion.css';
import './midnight-post.css';
import '../shared/surprises.css';
import '../shared/voice.css';
import '../shared/stage.css';
import './extras.css';
import { titleSize } from '../text';

/**
 * C · Correo de Medianoche. The markup is the prototype's (`C-Recorrido` and `Sorpresas`), class by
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

function Seal() {
  return (
    <div className="k pp">
      <div className="br">
        <div className="c0-seal foil">
          <div className="star" />
        </div>
      </div>
    </div>
  );
}

function Cover({ eyebrow, forText, fromText, startText, onStart }: CoverProps) {
  return (
    <div className="cp c0">
      <div className="abs rays c0-rays" />
      <Seal />
      <p className="eye k d2">{eyebrow}</p>
      <h1 className={`k d3 ${titleSize(forText)}`.trim()}>{forText}</h1>
      {fromText && <p className="from k d4">{fromText}</p>}
      <p className="tap k d6">{startText}</p>
      <button type="button" className="tapz" onClick={onStart} aria-label={startText} />
    </div>
  );
}

/** Messages longer than this step their type down (see extras.css). */
const LONG_MESSAGE = 150;
const messageClass = (text: string, extra: string) =>
  `msg k ${extra}${text.length > LONG_MESSAGE ? ' kd-long' : ''}`;

/** The arch among rays. Without a subject cut-out the whole photo sits inside the frame. */
function Arch({ imageUrl, text }: PhotoProps & { imageUrl: string }) {
  return (
    <div className="cp c1c">
      <div className="fw pz" style={{ '--z': 5 } as CSSProperties}>
        <div className="abs pz" style={{ '--z': -4, inset: 0 } as CSSProperties}>
          <div className="abs k c1-rin" style={{ inset: 0 }}>
            <div className="abs rays c1-rays" />
          </div>
        </div>
        <Photo src={imageUrl} className="ph popf arch k fd d1" />
        <i className="abs c1-base k fd d2" />
        <div className="abs c1-h k dn d4">
          <div className="sw">
            <i className="abs hangl" />
            <svg viewBox="0 0 100 112" aria-hidden="true">
              <path
                className="g"
                d="M50 0v20M50 20C28 16 18 40 28 70C46 60 52 40 50 20ZM50 20C72 16 82 40 72 70C54 60 48 40 50 20Z"
              />
              <circle className="mb" cx="42" cy="26" r="6" />
              <circle className="mb" cx="58" cy="30" r="6" />
            </svg>
          </div>
        </div>
      </div>
      {text && (
        <p
          data-kd-fit=""
          className={messageClass(text, 'd5 pz')}
          style={{ '--z': 2 } as CSSProperties}
        >
          {text}
        </p>
      )}
    </div>
  );
}

/** The iris: the photo opens in a circle, inside two rings that draw themselves. */
function Iris({ imageUrl, text }: PhotoProps & { imageUrl: string }) {
  return (
    <div className="cp c4c">
      <div className="fw pz" style={{ '--z': 4 } as CSSProperties}>
        <Photo src={imageUrl} className="ph iris" />
        <svg className="abs c4-svg" viewBox="0 0 132 132" aria-hidden="true">
          <circle className="g dr" cx="66" cy="66" r="55" />
          <circle className="g dr" cx="66" cy="66" r="63" style={{ animationDelay: '.5s' }} />
        </svg>
      </div>
      {text && (
        <p
          data-kd-fit=""
          className={messageClass(text, 'd8 pz')}
          style={{ '--z': 2 } as CSSProperties}
        >
          {text}
        </p>
      )}
      <div className="abs st k pp d6" style={{ left: 56, top: 96 }}>
        <div className="star tw" />
      </div>
      <div className="abs st k pp d7" style={{ left: 320, top: 150 }}>
        <div className="star tw" style={{ animationDelay: '-1s' }} />
      </div>
    </div>
  );
}

/** The midnight postcard: an airmail card with its moon, the photo in it when there is one. */
function Postcard({ imageUrl, text, postcardTitle, stampCaption }: PhotoProps) {
  return (
    <div className={`cp c10c${imageUrl ? '' : ' kd-nophoto'}`}>
      <div className="fw c10-fw pz" style={{ '--z': 5 } as CSSProperties}>
        <div className="abs k up d1 c10-card">
          <i className="abs c10-air" style={{ top: 0 }} />
          <i className="abs c10-air" style={{ bottom: 0 }} />
          <svg className="abs c10-fil" viewBox="0 0 292 392" aria-hidden="true">
            <path className="g dr" style={{ animationDelay: '.6s' }} d="M1 1H291V391H1Z" />
          </svg>
          <div className="abs k up d2 c10-moon" />
          {imageUrl && (
            <div className="abs k fd d3 c10-phw">
              <Photo src={imageUrl} className="ph c10-ph" />
            </div>
          )}
          <svg className="abs c10-hills" viewBox="0 0 292 44" aria-hidden="true">
            <path
              className="g dr"
              style={{ animationDelay: '1.2s' }}
              d="M0 40H292M0 40C20 14 50 10 74 40M218 40C238 8 270 12 292 40"
            />
          </svg>
          <div className="abs k zo d5 c10-st">
            <div className="foil c10-stf">
              <div className="star" />
            </div>
          </div>
          <div className="abs k zo d6 c10-pm">
            <div className="sp c10-ring" />
            <span>{stampCaption}</span>
          </div>
          <p className={`abs disp c10-ttl k d5 ${titleSize(postcardTitle)}`.trim()}>
            {postcardTitle}
          </p>
        </div>
      </div>
      {text && (
        <p data-kd-fit="" className={messageClass(text, 'd7')}>
          {text}
        </p>
      )}
      {[
        { left: 50 },
        { left: 150, animationDuration: '17s', animationDelay: '-6s' },
        { left: 250, animationDelay: '-10s' },
        { left: 340, animationDuration: '19s', animationDelay: '-3s' },
      ].map((style) => (
        <i key={style.left} className="snw" style={style} />
      ))}
    </div>
  );
}

function PhotoMemory(props: PhotoProps) {
  const { composition, imageUrl } = props;
  if (imageUrl && composition === 'arch') return <Arch {...props} imageUrl={imageUrl} />;
  if (imageUrl && composition === 'iris') return <Iris {...props} imageUrl={imageUrl} />;
  return <Postcard {...props} />;
}

const ICONS = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  again: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z',
} as const;

/** The stars of the constellation: where each one is, how large, and how it answers the voice. */
const STARS = [
  { cx: 62, cy: 118, r: 3.2, w: 1.4, kind: '' },
  { cx: 142, cy: 78, r: 2.4, w: 1, kind: 'm' },
  { cx: 250, cy: 176, r: 2.6, w: 1.6, kind: 's' },
  { cx: 300, cy: 108, r: 3.6, w: 0.9, kind: '' },
  { cx: 342, cy: 232, r: 2.2, w: 1.5, kind: 'm' },
  { cx: 330, cy: 420, r: 3, w: 1.2, kind: 's' },
  { cx: 232, cy: 504, r: 2.6, w: 1.1, kind: '' },
  { cx: 92, cy: 472, r: 2.2, w: 1.7, kind: 'm' },
  { cx: 44, cy: 300, r: 3.4, w: 1, kind: 's' },
] as const;

/** The "constellation": a halo, two rings and nine stars that move with the voice. */
function Voice({ status, onToggle, buttonLabel, time, caption, imageUrl }: VoiceProps) {
  const icon = status === 'play' ? ICONS.pause : status === 'end' ? ICONS.again : ICONS.play;
  return (
    <div className="vz wz wc">
      <svg className="csvg k fd" viewBox="0 0 390 620" aria-hidden="true">
        <g className="ln react">
          <path d="M62 118L142 78L250 176L300 108L342 232M300 108L250 176M342 232L330 420L232 504L92 472L44 300L62 118M232 504L250 176" />
        </g>
        {STARS.map((star) => (
          <circle
            key={`${star.cx}-${star.cy}`}
            className={`stx ${star.kind}`.trim()}
            style={{ '--w': star.w } as CSSProperties}
            cx={star.cx}
            cy={star.cy}
            r={star.r}
          />
        ))}
      </svg>
      <div className="hub">
        <div className="k fd d1">
          <div className="rays halo react" />
        </div>
        <div className="k fd d2">
          <div className="ring r2 react" />
        </div>
        <div className="k fd d3">
          <div className="ring r1 react" />
        </div>
        {imageUrl && (
          <div className="k fd d4">
            <Photo src={imageUrl} className="ph vph" />
          </div>
        )}
      </div>
      {[
        { left: 150, top: 440 },
        { left: 210, top: 460, animationDelay: '-2.5s' },
        { left: 240, top: 420, animationDelay: '-5s' },
        { left: 170, top: 470, animationDelay: '-6.5s' },
      ].map((style) => (
        <i key={style.left} className="wdust" style={style} />
      ))}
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

/** Wax-seal cards: a wrong one dims, the right one is sealed in gold. */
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
      <div className="abs rays c0-rays" />
      <Seal />
      <h2 className={`k d2 ${titleSize(title)}`.trim()}>{title}</h2>
      {fromText && <p className="k d3">{fromText}</p>}
      <button type="button" className="k d5" onClick={onReplay}>
        {replayLabel}
      </button>
      {watermark && <p className="k fd d7 kd-watermark">{watermark}</p>}
    </div>
  );
}

/** A sheet of gold with diagonal glints, as painted by the `Sorpresas` board. */
function paintScratchSurface(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  label: string,
) {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = '#BCA16B';
  context.fillRect(0, 0, width, height);
  for (let x = -height; x < width; x += 6) {
    context.strokeStyle = (x / 6) % 3 === 0 ? 'rgba(241,220,160,.55)' : 'rgba(16,32,27,.10)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x + 300, height);
    context.stroke();
  }
  context.strokeStyle = '#10201B';
  context.lineWidth = 1.5;
  context.strokeRect(14, 14, width - 28, height - 28);
  context.fillStyle = '#10201B';
  context.font = 'italic 400 28px "Bodoni Moda", Georgia, serif';
  context.textAlign = 'center';
  context.fillText(label, width / 2, 238, width - 40);
}

export const midnightPostKit: DirectionKit = {
  direction: 'MIDNIGHT_POST',
  compositions: [
    {
      id: 'arch',
      shots: { closeUp: 1, medium: 0.8, wide: 0.3, group: 0.3, none: 0.4 },
      orientations: { portrait: 1, square: 0.7, landscape: 0.3 },
      maxText: 150,
      photo: 'required',
    },
    {
      id: 'iris',
      shots: { wide: 0.9, group: 0.8, none: 0.8, medium: 0.7, closeUp: 0.6 },
      orientations: { square: 1, portrait: 0.7, landscape: 0.7 },
      maxText: 120,
      photo: 'required',
    },
    {
      id: 'postcard',
      shots: { medium: 0.7, closeUp: 0.6, wide: 0.6, group: 0.6, none: 0.6 },
      orientations: { portrait: 0.7, square: 0.7, landscape: 0.6 },
      maxText: 280,
      photo: 'optional',
    },
  ],
  Cover,
  Photo: PhotoMemory,
  Voice,
  voiceClass: '',
  triviaClass: 'tc v1',
  Trivia,
  End,
  surprise: {
    Backdrop: () => (
      <>
        <div className="abs rays rrays" />
        {[
          { left: 60, top: 560 },
          { left: 120, top: 600, animationDelay: '-2s' },
          { left: 300, top: 580, animationDelay: '-4s' },
          { left: 250, top: 620, animationDelay: '-1s' },
        ].map((style) => (
          <i key={style.left} className="xdust" style={style} />
        ))}
      </>
    ),
    PrizePhoto: ({ imageUrl }) => <Photo src={imageUrl} className="ph xpph" />,
    paintScratchSurface,
    scratchLabel: 'here',
    flakeColour: '#F1DCA0',
    shineColour: '241,220,160',
    ticketHeading: ({ ticketNight }) => ticketNight.toUpperCase(),
    letter: ({ fallback }) => fallback,
  },
};
