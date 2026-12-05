import React from 'react';

const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|error loading dynamically imported module/i;

/** Return true when an error indicates a stale or interrupted dynamic module import. */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error);
  return CHUNK_ERROR_RE.test(msg);
}

/** Wrap React.lazy with a single retry on transient or post-reload chunk import failures. */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      if (isChunkLoadError(err)) {
        await new Promise<void>((resolve) => setTimeout(resolve, 120));
        return await factory();
      }
      throw err;
    }
  });
}
