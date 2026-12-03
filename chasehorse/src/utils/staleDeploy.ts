/**
 * After a new deploy the old JavaScript files are deleted. A tab opened before the
 * deploy (or a cached page) then fails to load a page's code and would stay blank.
 * Reload once to pick up the new version; the time guard stops a reload loop if the
 * site is really down.
 */
const KEY = 'chasehorse-stale-reload-at';

export function reloadForNewDeploy(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 15000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // no storage: still reload once
  }
  window.location.reload();
  return true;
}

/** Wrap a lazy import so a missing file after a deploy reloads the page instead of going blank. */
export function retryImport<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch((err) => {
      if (reloadForNewDeploy()) return new Promise<T>(() => {}); // page is reloading
      throw err;
    });
}
