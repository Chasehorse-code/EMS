import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme';
import { platform, type DriverStatus } from '../../platform/platformClient';

/**
 * A new driver account: link it to the driver record the transporter created for this mobile
 * number. The transporter confirms it is really them; then the account opens in driver mode.
 */
export function DriverLinkScreen({ onLinked, onSignOut }: { onLinked: () => void; onSignOut: () => void }) {
  const { colors } = useTheme();
  const [status, setStatus] = useState<DriverStatus | null>(null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await platform.driverStatus();
      setStatus(s);
      if (s.driver) onLinked();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not check your status');
    }
  }, [onLinked]);
  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await platform.requestDriverLink(phone);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not send the request');
    } finally {
      setBusy(false);
    }
  };

  const pending = status?.pendingRequest;
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.xl }}>
      <Text style={[styles.h1, { color: colors.text }]}>Set up driver mode</Text>
      {pending ? (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.h2, { color: colors.text }]}>Waiting for your transporter</Text>
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            We asked {pending.vendorName ?? 'your transporter'} to confirm you are {pending.driverName}. This page updates by itself
            once they confirm — you can also call them to speed it up.
          </Text>
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.note, { color: colors.textSecondary }]}>
            Enter the mobile number your transporter has for you. They will confirm it is you.
          </Text>
          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            keyboardType="phone-pad"
            placeholder="98765 43210"
            placeholderTextColor={colors.textMuted}
            value={phone}
            onChangeText={setPhone}
            accessibilityLabel="Your mobile number"
          />
          <TouchableOpacity
            style={[styles.btn, { backgroundColor: colors.accent }]}
            disabled={busy || phone.replace(/\D/g, '').length < 10}
            onPress={submit}
          >
            <Text style={styles.btnText}>{busy ? 'Sending…' : 'Send to my transporter'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {message && <Text style={[styles.note, { color: colors.danger }]}>{message}</Text>}
      <TouchableOpacity onPress={onSignOut} style={{ marginTop: spacing.xl, alignSelf: 'center', padding: spacing.md }}>
        <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '800', marginBottom: spacing.lg },
  h2: { fontSize: 17, fontWeight: '700' },
  note: { fontSize: 14, lineHeight: 20, marginTop: spacing.sm },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.lg },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 18, marginTop: spacing.md, minHeight: 52 },
  btn: { borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
