import { MEDIA_LIMITS } from '@remember-me/shared-types';

export interface Size {
  width: number;
  height: number;
}

/** Scales a size down so that its longest edge fits `maxEdge`; never scales up. */
export function fitWithin(size: Size, maxEdge: number): Size {
  const scale = Math.min(1, maxEdge / Math.max(size.width, size.height));
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

export interface PreparedImage {
  /** What to upload: the shrunk photo, or the original when shrinking does not help. */
  blob: Blob;
  /**
   * Size the stored image will have: the server keeps the proportions and the same longest edge.
   * `null` when the browser could not decode the file.
   */
  size: Size | null;
}

/**
 * Shrinks a photo in the browser before upload, so that a 10 MB camera picture becomes a few
 * hundred KB on a mobile connection, and reports its size, which costs nothing here because the
 * photo is decoded anyway. Falls back to the original file if the browser cannot decode it.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const size = fitWithin(bitmap, MEDIA_LIMITS.imageMaxEdge);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    return { blob: blob && blob.size < file.size ? blob : file, size };
  } catch {
    return { blob: file, size: null };
  }
}
