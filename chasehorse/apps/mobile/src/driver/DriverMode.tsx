import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { activeToken } from './tracking';
import { LinkEntryScreen } from './screens/LinkEntryScreen';
import { AssignmentScreen } from './screens/AssignmentScreen';
import { colors } from './ui';

const LAST_TOKEN = 'loc.lastToken';

/*
 * Driver mode (formerly the Chasehorse Loc app). Which assignment to show, in order: the link the
 * app was opened with, the assignment that is still being tracked, the last link opened, otherwise
 * the "paste your link" screen. While an assignment is tracked, a different link cannot replace it.
 */
export function DriverMode({ linkToken, onExit }: { linkToken: string | null; onExit: () => void }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [notice, setNotice] = useState('');

  const open = useCallback(async (next: string) => {
    const tracking = await activeToken();
    if (tracking && tracking !== next) {
      setNotice('You opened a new link, but your current trip or task is still open. Complete it first.');
      setToken(tracking);
      return;
    }
    setNotice('');
    await SecureStore.setItemAsync(LAST_TOKEN, next);
    setToken(next);
  }, []);

  useEffect(() => {
    (async () => {
      if (linkToken) { await open(linkToken); return; }
      const tracking = await activeToken();
      const last = await SecureStore.getItemAsync(LAST_TOKEN);
      setToken(tracking ?? last ?? null);
    })().catch(() => setToken(null));
  }, [linkToken, open]);

  // Back to the "paste your link" screen, ready for the next trip.
  const forget = async () => {
    await SecureStore.deleteItemAsync(LAST_TOKEN).catch(() => undefined);
    setNotice('');
    setToken(null);
  };

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <Text style={styles.barTitle}>Driver mode</Text>
        <Pressable accessibilityRole="button" onPress={onExit} hitSlop={12}>
          <Text style={styles.barLink}>Sign in instead</Text>
        </Pressable>
      </View>
      {token === undefined ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} size="large" /></View>
      ) : token === null ? (
        <LinkEntryScreen onToken={(t) => void open(t)} />
      ) : (
        <AssignmentScreen key={token} token={token} notice={notice} onInvalid={forget} onNext={forget} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.card,
  },
  barTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  barLink: { fontSize: 14, fontWeight: '600', color: colors.brand },
});
