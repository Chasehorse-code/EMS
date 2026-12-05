import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { parseToken } from '../policy';
import { Banner, Button, Card, colors } from '../ui';

/*
 * First launch after installing from the download page: Android cannot pass the link into a freshly
 * installed APK, so the page copies the link before the download and this screen picks it up.
 */
export function LinkEntryScreen({ onToken }: { onToken: (token: string) => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Clipboard.getStringAsync().then((clip) => setFound(parseToken(clip))).catch(() => undefined);
  }, []);

  const submit = () => {
    const token = parseToken(text);
    if (!token) { setError('That does not look like a Chasehorse assignment link. Copy the full link from your message.'); return; }
    onToken(token);
  };

  return (
    <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
      <Text style={styles.brand}>ChaseHorse Driver</Text>
      <Text style={styles.lead}>Open the assignment link you received on WhatsApp or SMS, or paste it below.</Text>

      {found ? (
        <Card>
          <Text style={styles.h}>Assignment link found</Text>
          <Text style={styles.p}>We found an assignment link you copied.</Text>
          <Button title="Open this assignment" onPress={() => onToken(found)} />
        </Card>
      ) : null}

      <Card>
        <Text style={styles.h}>Paste your link</Text>
        <TextInput
          value={text}
          onChangeText={(v) => { setText(v); setError(''); }}
          placeholder="https://chasehorse.com/l/…"
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          multiline
        />
        {error ? <Text style={styles.err}>{error}</Text> : null}
        <Button title="Open assignment" onPress={submit} disabled={!text.trim()} />
      </Card>

      <Banner tone="info" title="No link?" body="Ask your dispatcher to send the assignment link again from Shipments → Driver GPS Sharing." />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, gap: 14 },
  brand: { fontSize: 26, fontWeight: '800', color: colors.brand, marginTop: 12 },
  lead: { fontSize: 15, color: colors.mute, lineHeight: 21 },
  h: { fontSize: 17, fontWeight: '700', color: colors.text },
  p: { fontSize: 14, color: colors.mute },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, minHeight: 64, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
  err: { color: colors.warn, fontSize: 13 },
});
