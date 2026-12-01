// @vitest-environment node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';
import {
  customProperties,
  keyframeNames,
  KEYFRAMES_PREFIX,
  portStylesheet,
  SCOPE,
} from './design-css/port';

/**
 * The stylesheets of the recipient experience are the prototype's, ported by a program. These tests
 * fail when a ported file is edited by hand or the reference changes without porting it again.
 * To port again: `UPDATE_DESIGN_CSS=1 pnpm --filter web test design-css`.
 */
const repo = path.join(import.meta.dirname, '..', '..', '..');
const design = path.join(repo, 'docs', 'design-system');
const shared = path.join(repo, 'apps', 'web', 'src', 'features', 'art-directions', 'shared');
const read = (file: string) => readFileSync(file, 'utf8');

/** Reference stylesheet → ported stylesheet. All of them are loaded together with `k`. */
const PORTED = [
  { reference: 'k.css', ported: 'motion.css' },
  { reference: 's.css', ported: 'surprises.css' },
  { reference: 'v.css', ported: 'voice.css' },
] as const;

const references = PORTED.map(({ reference }) => read(path.join(design, 'reference', reference)));
const names = new Set(references.flatMap((css) => [...keyframeNames(postcss.parse(css))]));

async function format(css: string, file: string): Promise<string> {
  const options = await prettier.resolveConfig(file);
  return prettier.format(css, { ...options, filepath: file });
}

const HEADER = (reference: string) =>
  `/* Ported from docs/design-system/reference/${reference} by apps/web/test/design-css/port.ts.\n` +
  `   Do not edit: apps/web/test/design-css.test.ts fails if this file differs from the port. */\n`;

describe('ported stylesheets', () => {
  it.each(PORTED)('$ported is the port of $reference', async ({ reference, ported }) => {
    const file = path.join(shared, ported);
    const expected = await format(
      HEADER(reference) + portStylesheet(read(path.join(design, 'reference', reference)), names),
      file,
    );
    if (process.env.UPDATE_DESIGN_CSS) writeFileSync(file, expected);
    expect(read(file)).toBe(expected);
  });

  it.each(PORTED)('$ported reaches nothing outside the stage frame', ({ ported }) => {
    const root = postcss.parse(read(path.join(shared, ported)));
    root.walkRules((rule) => {
      const inKeyframes = rule.parent?.type === 'atrule' && 'name' in rule.parent;
      if (inKeyframes && (rule.parent as postcss.AtRule).name === 'keyframes') return;
      for (const selector of rule.selectors) {
        expect(selector.startsWith(`${SCOPE} `), selector).toBe(true);
      }
    });
    root.walkAtRules('keyframes', (rule) => {
      expect(rule.params.startsWith(KEYFRAMES_PREFIX), rule.params).toBe(true);
    });
    root.walkDecls(/^animation(-name)?$/, (declaration) => {
      for (const name of names) {
        expect(declaration.value.split(/[\s,]+/), declaration.toString()).not.toContain(name);
      }
    });
  });

  it('keeps every rule and every declaration of the reference, but the prototype page', () => {
    for (const [index, { ported }] of PORTED.entries()) {
      const count = (css: string) => {
        let declarations = 0;
        postcss.parse(css).walkDecls(() => void (declarations += 1));
        return declarations;
      };
      const reference = postcss.parse(references[index] ?? '');
      let dropped = 0;
      reference.walkRules((rule) => {
        if (rule.selectors.every((selector) => selector === 'body' || selector === '.board')) {
          rule.walkDecls(() => void (dropped += 1));
        }
      });
      expect(count(read(path.join(shared, ported)))).toBe(count(references[index] ?? '') - dropped);
    }
  });
});

describe('tokens', () => {
  const tokens = () => read(path.join(shared, 'tokens.css'));
  const aliases = customProperties(read(path.join(shared, 'aliases.css')), SCOPE);
  const THEMES = [
    { theme: 'paper-cut', root: '.th-a', reference: 'a.css' },
    { theme: 'winter-notebook', root: '.th-b', reference: 'b.css' },
    { theme: 'midnight-post', root: '.th-c', reference: 'c.css' },
  ] as const;
  /** Short names a direction declares that are not aliases of a token, and why. */
  const UNALIASED: Record<(typeof THEMES)[number]['theme'], readonly string[]> = {
    // --ph1 --ph2 --phl: the "FOTO" placeholders of the prototype; real photos replace them.
    'paper-cut': ['--ph1', '--ph2', '--phl'],
    'winter-notebook': ['--ph1', '--ph2', '--phl'],
    // --cutw: C writes the stroke width without unit, for SVG; the token carries the unit.
    'midnight-post': ['--ph1', '--ph2', '--phl', '--cutw'],
  };

  const normal = (value: string) => value.toLowerCase().replace(/\s+/g, '').replace(/\b0\./g, '.');

  it('are the ones of the Design System, untouched', () => {
    const source = read(path.join(design, 'design-tokens.css'));
    if (process.env.UPDATE_DESIGN_CSS) writeFileSync(path.join(shared, 'tokens.css'), source);
    expect(read(path.join(shared, 'tokens.css'))).toBe(source);
  });

  it.each(THEMES)(
    'give $theme the values its prototype stylesheet has, through the short names',
    ({ theme, root, reference }) => {
      const long = customProperties(tokens(), `[data-kardoo-theme='${theme}']`);
      const short = customProperties(read(path.join(design, 'reference', reference)), root);
      expect(short.size).toBeGreaterThan(20);
      const checked: string[] = [];
      for (const [name, value] of short) {
        const alias = aliases.get(name);
        if (!alias) continue;
        const token = /^var\((--k-[\w-]+)\)$/.exec(alias)?.[1];
        expect(token, `${name} must be an alias of one token`).toBeDefined();
        expect(normal(long.get(token ?? '') ?? ''), `${theme} ${name} → ${token}`).toBe(
          normal(value),
        );
        checked.push(name);
      }
      // Whatever a direction declares and has no alias must be known: placeholders of the
      // prototype, or values that direction sets its own way.
      const unaliased = [...short.keys()].filter((name) => !aliases.has(name));
      expect(unaliased.sort()).toEqual([...UNALIASED[theme]].sort());
      expect(checked.length).toBe(short.size - unaliased.length);
    },
  );
});
