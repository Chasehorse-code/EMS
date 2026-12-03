import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, SafeAreaView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import { parseToken } from './src/policy';
import { activeToken } from './src/tracking';
import { LinkEntryScreen } from './src/screens/LinkEntryScreen';
import { AssignmentScreen } from './src/screens/AssignmentScreen';
import { colors } from './src/ui';
import { checkForUpdate } from './src/update';
import { UpdateBanner, UpdateRequiredScreen } from './src/screens/UpdateNotice';
import type { Release, UpdateState } from './src/policy';

const LAST_TOKEN = 'loc.lastToken';

/*
 * Which assignment to show, in order: the link the app was opened with, the assignment that is
 * still being tracked, the last link opened, otherwise the "paste your link" screen.
 * While an assignment is being tracked, a different link cannot replace it.
 */
export default function App() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [notice, setNotice] = useState('');
  const [update, setUpdate] = useState<{ state: UpdateState; release: Release | null }>({ state: 'current', release: null });
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [tracking, setTracking] = useState(false);

  // Checks for a newer build on launch and whenever the app comes back to the screen (at most every 6 h).
  useEffect(() => {
    const check = async () => {
      setUpdate(await checkForUpdate());
      setTracking(!!(await activeToken()));
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => sub.remove();
  }, []);

  const open = useCallback(async (next: string | null) => {
    if (!next) return;
    const tracking = await activeToken();
    if (tracking && tracking !== next) {
      setNotice('You opened a new assignment link, but your current assignment is still open. Complete it first.');
      setToken(tracking);
      return;
    }
    setNotice('');
    await SecureStore.setItemAsync(LAST_TOKEN, next);
    setToken(next);
  }, []);

  useEffect(() => {
    (async () => {
      const fromLink = parseToken(await Linking.getInitialURL());
      const tracking = await activeToken();
      const last = await SecureStore.getItemAsync(LAST_TOKEN);
      if (fromLink) await open(fromLink);
      else setToken(tracking ?? last ?? null);
    })().catch(() => setToken(null));
    const sub = Linking.addEventListener('url', ({ url }) => { void open(parseToken(url)); });
    return () => sub.remove();
  }, [open]);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      {/* An outdated build blocks only when nothing is being tracked; mid-assignment it warns instead. */}
      {update.state === 'required' && update.release && !tracking ? (
        <UpdateRequiredScreen release={update.release} />
      ) : (
        <>
          {!updateDismissed || update.state === 'required' ? (
            <UpdateBanner state={update.state} release={update.release} onDismiss={() => setUpdateDismissed(true)} />
          ) : null}
          {renderMain()}
        </>
      )}
    </SafeAreaView>
  );

  // Back to the "paste your link" screen, ready for the next trip.
  async function forget() {
    await SecureStore.deleteItemAsync(LAST_TOKEN).catch(() => undefined);
    setNotice('');
    setTracking(!!(await activeToken()));
    setToken(null);
  }

  function renderMain() {
    return token === undefined ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} size="large" /></View>
      ) : token === null ? (
        <LinkEntryScreen onToken={(t) => void open(t)} />
      ) : (
        <AssignmentScreen
          key={token}
          token={token}
          notice={notice}
          onInvalid={forget}
          onNext={forget}
        />
      );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
