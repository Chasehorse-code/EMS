import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Location from 'expo-location';
import { useTheme } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme';
import { platform, type DriverTrip, type Handover } from '../../platform/platformClient';
import { SharingCard } from '../../platform/SharingCard';

const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? 'https://chasehorse.com';

const STATUS_TEXT: Record<string, string> = {
  scheduled: 'Ready to start', in_transit: 'On the way', arrived: 'Arrived', delivered: 'Delivered', cancelled: 'Cancelled',
};

/**
 * Truck driver: today's trip, location tracking, and handing the truck to another driver
 * (or taking it over with the SMS code).
 */
export function DriverHomeScreen() {
  const { colors } = useTheme();
  const [trips, setTrips] = useState<DriverTrip[]>([]);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [handoverFor, setHandoverFor] = useState<DriverTrip | null>(null);
  const [form, setForm] = useState({ phone: '', reason: '' });
  const [otp, setOtp] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [t, h] = await Promise.all([platform.driverTrips(), platform.myHandovers()]);
      setTrips(t);
      setHandovers(h);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your trips');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const current = trips.filter((t) => t.current);
  const past = trips.filter((t) => !t.current);
  const incoming = handovers.filter((h) => h.status === 'APPROVED' && !trips.some((t) => t.current && t.id === h.tripId));
  const outgoing = handovers.filter((h) => (h.status === 'REQUESTED' || h.status === 'APPROVED') && trips.some((t) => t.current && t.id === h.tripId));

  const requestHandover = async () => {
    if (!handoverFor) return;
    setBusy(true);
    try {
      let lat: number | undefined, lon: number | undefined;
      try {
        const pos = await Location.getLastKnownPositionAsync();
        lat = pos?.coords.latitude;
        lon = pos?.coords.longitude;
      } catch { /* optional */ }
      await platform.startHandover(handoverFor.id, form.phone, form.reason, lat, lon);
      Alert.alert('Handover requested', 'Your transporter will approve it. The new driver then gets a code by SMS.');
      setHandoverFor(null);
      setForm({ phone: '', reason: '' });
      await load();
    } catch (e) {
      Alert.alert('Could not request handover', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (h: Handover) => {
    setBusy(true);
    try {
      await platform.verifyHandover(h.id, otp[h.id] ?? '');
      Alert.alert('You are now the driver', `You have taken over ${h.vehicleNo ?? h.tripRef}. Start tracking the trip below.`);
      await load();
    } catch (e) {
      Alert.alert('Code not accepted', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  const resend = async (h: Handover) => {
    try {
      await platform.resendHandoverCode(h.id);
      Alert.alert('Code sent', `A new code was sent to ${h.toDriverPhoneMasked}.`);
    } catch (e) {
      Alert.alert('Could not resend', e instanceof Error ? e.message : 'Try again');
    }
  };

  const text = { color: colors.text };
  const muted = { color: colors.textSecondary };

  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={[styles.h1, text]}>My trips</Text>
      {error && <Text style={[styles.note, { color: colors.danger }]}>{error}</Text>}

      {incoming.map((h) => (
        <View key={h.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.accent }]}>
          <Text style={[styles.h2, text]}>Take over {h.vehicleNo ?? h.tripRef}</Text>
          <Text style={[styles.note, muted]}>
            {h.fromDriverName ?? 'The driver'} is handing this truck to you. Enter the 6-digit code sent to {h.toDriverPhoneMasked}.
          </Text>
          <TextInput
            style={[styles.input, styles.otp, { borderColor: colors.border, color: colors.text }]}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="••••••"
            placeholderTextColor={colors.textMuted}
            value={otp[h.id] ?? ''}
            onChangeText={(v) => setOtp({ ...otp, [h.id]: v.replace(/\D/g, '') })}
            accessibilityLabel="Handover code"
          />
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, { borderColor: colors.border }]} onPress={() => resend(h)}>
              <Text style={[styles.btnText, text]}>Send a new code</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.primary, { backgroundColor: colors.accent }]}
              disabled={busy || (otp[h.id] ?? '').length !== 6}
              onPress={() => verify(h)}
            >
              <Text style={[styles.btnText, { color: '#fff' }]}>{busy ? 'Checking…' : 'Take over'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {!loading && current.length === 0 && incoming.length === 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.h2, text]}>No active trip</Text>
          <Text style={[styles.note, muted]}>When your transporter assigns you to a truck, the trip appears here. Pull down to refresh.</Text>
        </View>
      )}

      {current.map((t) => {
        const pendingOut = outgoing.find((h) => h.tripId === t.id);
        return (
          <View key={t.id}>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.h2, text]}>{t.ref} · {STATUS_TEXT[t.status] ?? t.status}</Text>
              <Text style={[styles.route, text]}>{t.fromName ?? '—'}  →  {t.toName ?? '—'}</Text>
              <Text style={[styles.note, muted]}>
                {[t.vehicleNo, t.material, t.clientName && `for ${t.clientName}`].filter(Boolean).join(' · ')}
              </Text>
              {t.plannedArrival && <Text style={[styles.note, muted]}>Planned arrival {new Date(t.plannedArrival).toLocaleString()}</Text>}
              <View style={styles.actions}>
                {t.podToken && (
                  <TouchableOpacity style={[styles.btn, { borderColor: colors.border }]}
                    onPress={() => Linking.openURL(`${WEB_URL}/driver/${t.podToken}`)}>
                    <Text style={[styles.btnText, text]}>Upload POD</Text>
                  </TouchableOpacity>
                )}
                {!pendingOut && (
                  <TouchableOpacity style={[styles.btn, { borderColor: colors.border }]} onPress={() => setHandoverFor(t)}>
                    <Text style={[styles.btnText, text]}>Hand over truck</Text>
                  </TouchableOpacity>
                )}
              </View>
              {pendingOut && (
                <Text style={[styles.note, { color: colors.warning }]}>
                  Handover to {pendingOut.toDriverName}: {pendingOut.status === 'REQUESTED' ? 'waiting for your transporter to approve' : 'waiting for them to enter the code'}.
                </Text>
              )}
            </View>
            <SharingCard module="TMS" tripId={t.id} tripLabel={t.ref} />
          </View>
        );
      })}

      {handoverFor && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.accent }]}>
          <Text style={[styles.h2, text]}>Hand over {handoverFor.vehicleNo ?? handoverFor.ref}</Text>
          <Text style={[styles.note, muted]}>Enter the new driver's mobile number. They must already use the Chasehorse app.</Text>
          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            keyboardType="phone-pad" placeholder="New driver's mobile" placeholderTextColor={colors.textMuted}
            value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })}
          />
          <TextInput
            style={[styles.input, { borderColor: colors.border, color: colors.text }]}
            placeholder="Reason (e.g. driving hours finished)" placeholderTextColor={colors.textMuted}
            value={form.reason} onChangeText={(v) => setForm({ ...form, reason: v })}
          />
          <View style={styles.actions}>
            <TouchableOpacity style={[styles.btn, { borderColor: colors.border }]} onPress={() => setHandoverFor(null)}>
              <Text style={[styles.btnText, text]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.primary, { backgroundColor: colors.accent }]}
              disabled={busy || form.phone.replace(/\D/g, '').length < 10 || form.reason.trim().length < 3}
              onPress={requestHandover}
            >
              <Text style={[styles.btnText, { color: '#fff' }]}>{busy ? 'Sending…' : 'Request handover'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {past.length > 0 && <Text style={[styles.h2, text, { marginTop: spacing.lg }]}>Recent trips</Text>}
      {past.map((t) => (
        <View key={t.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.note, text]}>{t.ref} · {t.fromName} → {t.toName}</Text>
          <Text style={[styles.note, muted]}>{STATUS_TEXT[t.status] ?? t.status}{t.vehicleNo ? ` · ${t.vehicleNo}` : ''}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '800', marginBottom: spacing.md },
  h2: { fontSize: 17, fontWeight: '700' },
  route: { fontSize: 18, fontWeight: '700', marginTop: spacing.sm },
  note: { fontSize: 14, lineHeight: 20, marginTop: spacing.xs },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.lg, marginBottom: spacing.lg },
  input: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: 16, marginTop: spacing.md, minHeight: 48 },
  otp: { fontSize: 26, letterSpacing: 10, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  btn: { borderWidth: 1, borderRadius: radius.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, minHeight: 48, justifyContent: 'center' },
  primary: { borderWidth: 0 },
  btnText: { fontSize: 15, fontWeight: '700' },
});
