import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';
import { WEB_URL } from '../config';
import { parseToken } from '../driver/policy';
import { colors } from '../driver/ui';

/** Messages the website sends (see src/utils/nativeApp.ts in the website). */
export type WebMessage =
  | { type: 'session'; accessToken: string; userId: string; role: string | null; name: string | null }
  | { type: 'signed-out' }
  | { type: 'open-driver'; token?: string };

export interface WebPortalHandle { go(path: string): void }

const WEB_HOST = WEB_URL.replace(/^https?:\/\//, '').split('/')[0];
/** Hosts that stay inside the app; everything else (maps, WhatsApp, phone, files) opens outside. */
const INSIDE = new Set([WEB_HOST, 'chasehorse.com', 'www.chasehorse.com']);

function hostOf(url: string): string | null {
  const m = /^https?:\/\/([^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : null;
}

/**
 * The full ChaseHorse website (public pages, sign-in and every role's portal), exactly as in a
 * browser. Driver links (/l/<token>) are handed to the native Driver mode instead.
 */
export const WebPortal = forwardRef<WebPortalHandle, {
  startPath: string;
  onMessage: (m: WebMessage) => void;
  onDriverLink: (token: string) => void;
  onUrl: (url: string) => void;
}>(function WebPortal({ startPath, onMessage, onDriverLink, onUrl }, ref) {
  const web = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [failed, setFailed] = useState(false);
  const [key, setKey] = useState(0);

  useImperativeHandle(ref, () => ({
    go(path: string) {
      const url = `${WEB_URL}${path.startsWith('/') ? path : `/${path}`}`;
      web.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url)}); true;`);
    },
  }), []);

  // Android back button walks back through the website first.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) { web.current?.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const handleMessage = useCallback((e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as WebMessage;
      if (m && typeof m.type === 'string') onMessage(m);
    } catch { /* not ours */ }
  }, [onMessage]);

  const allowLoad = useCallback((req: ShouldStartLoadRequest) => {
    const url = req.url;
    if (url.startsWith('about:') || url.startsWith('blob:') || url.startsWith('data:')) return true;
    const host = hostOf(url);
    if (host && INSIDE.has(host)) {
      const token = /\/l\/[0-9a-f-]{36}/i.test(url) ? parseToken(url) : null;
      if (token) { onDriverLink(token); return false; }
      return true;
    }
    // Supabase signed file links, Google Maps, WhatsApp, tel:, mailto: and other sites.
    if (req.isTopFrame === false && host) return true;
    void Linking.openURL(url).catch(() => undefined);
    return false;
  }, [onDriverLink]);

  const onNav = useCallback((nav: WebViewNavigation) => {
    setCanGoBack(nav.canGoBack);
    onUrl(nav.url);
    // Single-page navigation inside the website does not pass through allowLoad.
    if (/\/l\/[0-9a-f-]{36}/i.test(nav.url)) {
      const token = parseToken(nav.url);
      if (token) onDriverLink(token);
    }
  }, [onDriverLink, onUrl]);

  if (failed) {
    return (
      <View style={styles.center}>
        <Text style={styles.h}>No internet connection</Text>
        <Text style={styles.mute}>ChaseHorse needs the internet for this page. Any trip or task you are tracking keeps saving your location on the phone.</Text>
        <Pressable style={styles.btn} onPress={() => { setFailed(false); setKey((k) => k + 1); }}>
          <Text style={styles.btnText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <WebView
      key={key}
      ref={web}
      source={{ uri: `${WEB_URL}${startPath}` }}
      onMessage={handleMessage}
      onShouldStartLoadWithRequest={allowLoad}
      onNavigationStateChange={onNav}
      onError={() => setFailed(true)}
      onHttpError={() => undefined}
      onRenderProcessGone={() => setKey((k) => k + 1)}
      onContentProcessDidTerminate={() => web.current?.reload()}
      startInLoadingState
      renderLoading={() => (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator color={colors.brand} size="large" />
        </View>
      )}
      applicationNameForUserAgent="ChaseHorseApp/1.0"
      javaScriptEnabled
      domStorageEnabled
      sharedCookiesEnabled
      thirdPartyCookiesEnabled
      geolocationEnabled
      allowsBackForwardNavigationGestures
      allowFileAccess={false}
      mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
      setSupportMultipleWindows={false}
      pullToRefreshEnabled
      overScrollMode="never"
      textZoom={100}
      style={styles.web}
    />
  );
});

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#F3F1EB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg },
  h: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  mute: { fontSize: 14, color: colors.mute, textAlign: 'center', marginBottom: 16 },
  btn: { backgroundColor: colors.brand, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  btnText: { color: '#fff', fontWeight: '700' },
});
