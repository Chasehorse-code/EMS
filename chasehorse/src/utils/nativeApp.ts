/**
 * Bridge to the ChaseHorse Android/iOS app, which shows this website inside a WebView.
 *
 * The app adds `window.ReactNativeWebView`; messages sent here let it open the native Driver mode
 * and run background location for the signed-in person's tasks. On a normal browser every call is
 * a no-op, so the website behaves exactly the same everywhere.
 */

export type AppMessage =
  | { type: 'session'; accessToken: string; userId: string; role: string | null; name: string | null }
  | { type: 'signed-out' }
  | { type: 'open-driver'; token?: string };

interface NativeBridge { postMessage(data: string): void }

function bridge(): NativeBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { ReactNativeWebView?: NativeBridge }).ReactNativeWebView ?? null;
}

/** True when the page runs inside the ChaseHorse app. */
export function isNativeApp(): boolean {
  return bridge() !== null;
}

export function postToApp(message: AppMessage): void {
  try {
    bridge()?.postMessage(JSON.stringify(message));
  } catch {
    /* the app is closing */
  }
}
