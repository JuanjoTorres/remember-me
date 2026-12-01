import postcss, { type AtRule, type Root } from 'postcss';

/**
 * Turns a stylesheet of the Design System prototype (`docs/design-system/reference`) into one the
 * application can load next to Tailwind, changing nothing a browser would render differently
 * inside the stage:
 *
 * - every selector is scoped under `.kd`, the frame that wraps the stage, so the short class names
 *   of the prototype (`.k`, `.cp`, `.in`) cannot reach the rest of the site;
 * - every `@keyframes` gets the `kd-` prefix, and so does each use of it, so `spin`, `in` or `out`
 *   cannot collide with keyframes of the site;
 * - the rules that only lay out the prototype's page (`body`, `.board`) are dropped.
 *
 * Deliberate differences from the prototype never go here: they are written by hand in a separate
 * stylesheet, where they can be reviewed.
 */
export const SCOPE = '.kd';
export const KEYFRAMES_PREFIX = 'kd-';

const PROTOTYPE_PAGE_SELECTORS = new Set(['body', '.board']);
const ANIMATION_PROPERTIES = new Set(['animation', 'animation-name']);

/** Splits an `animation` value into words and the separators between them, outside parentheses. */
function tokens(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  const flush = () => {
    if (current) parts.push(current);
    current = '';
  };
  for (const character of value) {
    if (character === '(') depth += 1;
    if (character === ')') depth -= 1;
    if (depth === 0 && /[\s,]/.test(character)) {
      flush();
      parts.push(character);
    } else {
      current += character;
    }
  }
  flush();
  return parts;
}

export function keyframeNames(root: Root): Set<string> {
  const names = new Set<string>();
  root.walkAtRules('keyframes', (rule) => void names.add(rule.params.trim()));
  return names;
}

function insideKeyframes(node: { parent?: unknown }): boolean {
  let parent = node.parent as (AtRule & { parent?: unknown }) | undefined;
  while (parent) {
    if (parent.type === 'atrule' && parent.name === 'keyframes') return true;
    parent = parent.parent as typeof parent;
  }
  return false;
}

/**
 * `names` are the keyframes of every stylesheet that is loaded together: a direction's stylesheet
 * uses the keyframes of the shared one.
 */
export function portStylesheet(css: string, names: ReadonlySet<string>): string {
  const root = postcss.parse(css);

  root.walkAtRules('keyframes', (rule) => {
    rule.params = `${KEYFRAMES_PREFIX}${rule.params.trim()}`;
  });

  root.walkRules((rule) => {
    if (insideKeyframes(rule)) return;
    const kept = rule.selectors.filter((selector) => !PROTOTYPE_PAGE_SELECTORS.has(selector));
    if (kept.length === 0) {
      rule.remove();
      return;
    }
    rule.selectors = kept.map((selector) => `${SCOPE} ${selector}`);
  });

  root.walkDecls((declaration) => {
    if (!ANIMATION_PROPERTIES.has(declaration.prop)) return;
    declaration.value = tokens(declaration.value)
      .map((token) => (names.has(token) ? `${KEYFRAMES_PREFIX}${token}` : token))
      .join('');
  });

  return root.toString();
}

/** Custom properties declared by the first rule that matches `selector` exactly. */
export function customProperties(css: string, selector: string): Map<string, string> {
  const found = new Map<string, string>();
  postcss.parse(css).walkRules((rule) => {
    if (found.size > 0 || !rule.selectors.includes(selector)) return;
    rule.walkDecls(/^--/, (declaration) => void found.set(declaration.prop, declaration.value));
  });
  return found;
}
