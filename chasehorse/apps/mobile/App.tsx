import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, SafeAreaView, StatusBar as RNStatusBar, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { parseToken, type Release, type UpdateState } from './src/driver/policy';
import { activeToken, resumeTracking } from './src/driver/tracking';
import { checkForUpdate } from './src/driver/update';
import { UpdateBanner, UpdateRequiredScreen } from './src/driver/screens/UpdateNotice';
import { DriverMode } from './src/driver/DriverMode';
import { colors } from './src/driver/ui';
import { LeadBar } from './src/lead/LeadBar';
import { WebPortal, type WebMessage, type WebPortalHandle } from './src/web/WebPortal';
import { WEB_URL } from './src/config';

const MODE_KEY = 'app.mode';      // 'driver' while Driver mode is open, so it reopens there
const LAST_URL_KEY = 'app.lastUrl'; // last website page of a signed-in person

/*
 * ChaseHorse app:
 * - the website (public pages, sign-in, every role's portal) in a WebView, identical to the browser;
 * - Driver mode (the former Chasehorse Loc app), opened from the sign-in page or a trip link;
 * - for signed-in field workers / on-field leads, the location check at sign-in and background
 *   tracking of the task in progress (LeadBar).
 */
export default function App() {
  const [mode, setMode] = useState<'web' | 'driver' | undefined>(undefined);
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [startPath, setStartPath] = useState('/');
  const [session, setSession] = useState<{ accessToken: string; userId: string } | null>(null);
  const [update, setUpdate] = useState<{ state: UpdateState; release: Release | null }>({ state: 'current', release: null });
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [tracking, setTracking] = useState(false);
  const portal = useRef<WebPortalHandle>(null);
  const signedIn = useRef(false);

  const openDriver = useCallback((token: string | null) => {
    setLinkToken(token);
    setMode('driver');
    void SecureStore.setItemAsync(MODE_KEY, 'driver');
  }, []);

  const openWeb = useCallback(() => {
    setLinkToken(null);
    setMode('web');
    void SecureStore.deleteItemAsync(MODE_KEY);
  }, []);

  // First screen: a trip link the app was opened with, else Driver mode if that was open, else the
  // website (the last page for a signed-in person, so they do not land on the home page each time).
  useEffect(() => {
    (async () => {
      const fromLink = parseToken(await Linking.getInitialURL());
      if (fromLink) { openDriver(fromLink); return; }
      const lastUrl = await SecureStore.getItemAsync(LAST_URL_KEY);
      if (lastUrl?.startsWith(WEB_URL)) setStartPath(lastUrl.slice(WEB_URL.length) || '/');
      setMode((await SecureStore.getItemAsync(MODE_KEY)) === 'driver' ? 'driver' : 'web');
    })().catch(() => setMode('web'));
    const sub = Linking.addEventListener('url', ({ url }) => {
      const token = parseToken(url);
      if (token) openDriver(token);
    });
    return () => sub.remove();
  }, [openDriver]);

  // Update check and tracking restart whenever the app comes back to the screen.
  useEffect(() => {
    const check = async () => {
      setUpdate(await checkForUpdate());
      const token = await activeToken();
      setTracking(!!token);
      if (token) await resumeTracking(token).catch(() => undefined);
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback((m: WebMessage) => {
    if (m.type === 'session') {
      signedIn.current = true;
      setSession({ accessToken: m.accessToken, userId: m.userId });
    } else if (m.type === 'signed-out') {
      signedIn.current = false;
      setSession(null);
      void SecureStore.deleteItemAsync(LAST_URL_KEY);
    } else if (m.type === 'open-driver') {
      openDriver(m.token ? parseToken(m.token) : null);
    }
  }, [openDriver]);

  const onUrl = useCallback((url: string) => {
    if (signedIn.current && url.startsWith(WEB_URL) && !/\/(login|l\/)/.test(url)) {
      void SecureStore.setItemAsync(LAST_URL_KEY, url);
    }
  }, []);

  const blocked = update.state === 'required' && update.release && !tracking;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" translucent />
      {blocked && update.release ? (
        <UpdateRequiredScreen release={update.release} />
      ) : mode === undefined ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} size="large" /></View>
      ) : (
        <>
          {!updateDismissed || update.state === 'required' ? (
            <UpdateBanner state={update.state} release={update.release} onDismiss={() => setUpdateDismissed(true)} />
          ) : null}
          {mode === 'driver' ? (
            <DriverMode linkToken={linkToken} onExit={openWeb} />
          ) : (
            <View style={styles.fill}>
              {session ? <LeadBar accessToken={session.accessToken} onOpenTasks={() => portal.current?.go('/tasks')} /> : null}
              <WebPortal
                ref={portal}
                startPath={startPath}
                onMessage={onMessage}
                onDriverLink={(t) => openDriver(t)}
                onUrl={onUrl}
              />
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight ?? 0 : 0 },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
