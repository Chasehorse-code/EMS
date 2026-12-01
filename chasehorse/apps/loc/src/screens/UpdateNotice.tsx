import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { Release, UpdateState } from '../policy';
import { Banner, Button } from '../ui';

const HOW = 'Tap Download, open the file and tap Install. Your current assignment and tracking are kept.';

/** Banner shown above the screens when a newer build is published. */
export function UpdateBanner({ state, release, onDismiss }: { state: UpdateState; release: Release | null; onDismiss: () => void }) {
  if (state === 'current' || !release) return null;
  const required = state === 'required';
  return (
    <View style={styles.wrap}>
      <Banner
        tone={required ? 'warn' : 'info'}
        title={required ? `Update required (version ${release.version})` : `New version available (${release.version})`}
        body={[release.notes, HOW].filter(Boolean).join('\n')}
      />
      <Button title="Download update" kind={required ? 'danger' : 'primary'} onPress={() => void Linking.openURL(release.apk_url)} />
      {!required ? <Button title="Later" kind="secondary" onPress={onDismiss} /> : null}
    </View>
  );
}

/** Full screen when this build is too old to use and no assignment is being tracked. */
export function UpdateRequiredScreen({ release }: { release: Release }) {
  return (
    <View style={styles.full}>
      <Text style={styles.h}>Update Chasehorse Loc</Text>
      <Banner tone="warn" title={`Version ${release.version} is required`} body={[release.notes, HOW].filter(Boolean).join('\n')} />
      <Button title="Download update" onPress={() => void Linking.openURL(release.apk_url)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  full: { flex: 1, justifyContent: 'center', padding: 16, gap: 14 },
  h: { fontSize: 22, fontWeight: '800' },
});
