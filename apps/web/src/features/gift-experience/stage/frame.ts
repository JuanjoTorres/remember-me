import type { ImageMeta } from '@remember-me/shared-types';

/**
 * The proportion (width over height) a photo frame takes, so the photo fills it whole. Faces are
 * not looked for (owner decision, 2026-12-03), so the frame follows the photo instead of a focal
 * point choosing what to keep, and it follows it whatever its proportion (owner decision,
 * 2026-12-04): each direction fits the frame inside the box its design gave it, so a very tall photo
 * gives a narrow frame and a very wide one a low frame. A photo whose size is not known gets the
 * design's portrait frame.
 */
export const DEFAULT_FRAME_RATIO = 3 / 4;

export function frameRatio(imageMeta: Pick<ImageMeta, 'width' | 'height'> | null): number {
  if (!imageMeta || !(imageMeta.width > 0) || !(imageMeta.height > 0)) return DEFAULT_FRAME_RATIO;
  // Rounded so the server and the browser write the same style.
  return Math.round((imageMeta.width / imageMeta.height) * 10000) / 10000;
}
