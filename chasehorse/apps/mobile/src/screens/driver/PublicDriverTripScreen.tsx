import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SecureStore from 'expo-secure-store';
import { supabase } from '../../config/supabase';
import { colors, spacing, radius } from '../../theme';

const TASK = 'chasehorse-public-driver-trip-location';
const TOKEN_KEY = 'public-driver-trip-token';
type Trip = { ref: string; status: 'scheduled' | 'in_transit' | 'arrived'; vehicle_no: string | null; from_name: string; to_name: string; distance_km: number; progress_km: number; pickup_at: string | null; planned_arrival: string | null };

if (!TaskManager.isTaskDefined(TASK)) TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error) return;
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations ?? [];
  if (!token) return;
  for (const location of locations) {
    const { data, error: pingError } = await supabase.rpc('tms_driver_ping', { p_token: token, p_lat: location.coords.latitude, p_lon: location.coords.longitude, p_speed_kmh: location.coords.speed != null ? Math.round(location.coords.speed * 3.6) : null, p_acc: Math.round(location.coords.accuracy ?? 0) });
    if (pingError) return;
    if (data === 'arrived') {
      await Location.stopLocationUpdatesAsync(TASK).catch(() => undefined);
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      return;
    }
  }
});

export function PublicDriverTripScreen({ token }: { token: string }) {
  const [trip, setTrip] = useState<Trip | null | undefined>();
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('tms_driver_trip', { p_token: token });
    if (error) { setTrip(null); return; }
    setTrip((data as Trip | null) ?? null);
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { Location.hasStartedLocationUpdatesAsync(TASK).then(setSharing).catch(() => setSharing(false)); }, []);

  const start = async () => {
    setBusy(true);
    try {
      const foreground = await Location.requestForegroundPermissionsAsync();
      if (foreground.status !== 'granted') throw new Error('Allow location access to share your trip location.');
      const background = await Location.requestBackgroundPermissionsAsync();
      if (background.status !== 'granted') throw new Error('Allow background location so tracking continues when your screen is off.');
      await SecureStore.setItemAsync(TOKEN_KEY, token);
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.High, timeInterval: 30_000, distanceInterval: 100,
        pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
        foregroundService: { notificationTitle: 'Chasehorse trip tracking', notificationBody: 'Sharing location for this delivery. Tap Stop in the app when finished.', notificationColor: '#D9531E', killServiceOnDestroy: false },
      });
      setSharing(true); setMessage('Location sharing started. You can stop it here when the trip is complete.');
    } catch (e) { Alert.alert('Location not started', e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  const stop = async () => {
    setBusy(true);
    try { if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK); await SecureStore.deleteItemAsync(TOKEN_KEY); setSharing(false); setMessage('Location sharing stopped.'); }
    catch { setMessage('Could not stop location sharing. Please try again.'); }
    finally { setBusy(false); }
  };

  return <ScrollView contentContainerStyle={s.page}>
    <Text style={s.brand}>CHASEHORSE</Text><Text style={s.tag}>DRIVER TRIP</Text>
    {trip === undefined ? <Text style={s.muted}>Loading trip…</Text> : !trip ? <View style={s.card}><Text style={s.title}>Trip link unavailable</Text><Text style={s.muted}>Ask your transporter for a current trip link.</Text></View> : <>
      <View style={s.card}><Text style={s.ref}>{trip.ref}</Text><Text style={s.route}>⌖  {trip.from_name}</Text><Text style={s.route}>➤  {trip.to_name}</Text><View style={s.rule}/><Text style={s.label}>TRUCK</Text><Text style={s.value}>{trip.vehicle_no || '—'}</Text><Text style={s.label}>DISTANCE</Text><Text style={s.value}>{Math.round(trip.progress_km)} / {Math.round(trip.distance_km)} km</Text><Text style={s.status}>{trip.status.replace('_', ' ').toUpperCase()}</Text></View>
      <View style={s.card}><Text style={s.title}>Share live location</Text><Text style={s.muted}>Location is shared for this trip while sharing is on. It can continue when the screen is off.</Text><TouchableOpacity disabled={busy} onPress={sharing ? stop : start} style={[s.button, sharing && s.stop]}><Text style={s.buttonText}>{busy ? 'Please wait…' : sharing ? 'Stop sharing location' : 'Start sharing location'}</Text></TouchableOpacity>{!!message && <Text style={s.muted}>{message}</Text>}</View>
      {trip.status === 'arrived' && <View style={s.card}><Text style={s.title}>Trip completed</Text><Text style={s.muted}>Stop location sharing if it is still active.</Text></View>}
    </>}
  </ScrollView>;
}
const s = StyleSheet.create({ page: { flexGrow: 1, backgroundColor: colors.bgLight, padding: spacing.lg, paddingTop: spacing.huge, gap: spacing.md }, brand: { fontWeight: '900', fontSize: 20, color: colors.ink, textAlign: 'center', letterSpacing: 2 }, tag: { color: colors.primaryOrange, fontWeight: '800', textAlign: 'center', marginBottom: spacing.sm }, card: { backgroundColor: '#fff', borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm }, ref: { fontWeight: '800', fontSize: 17 }, route: { fontSize: 20, fontWeight: '700', color: colors.ink }, rule: { height: 1, backgroundColor: colors.borderLight, marginVertical: spacing.sm }, label: { fontSize: 11, color: colors.textDarkSecondary, marginTop: spacing.xs }, value: { fontSize: 16, fontWeight: '700' }, status: { alignSelf: 'flex-start', backgroundColor: colors.surfaceSunken, padding: spacing.sm, borderRadius: radius.full, fontWeight: '700', marginTop: spacing.sm }, title: { fontWeight: '800', fontSize: 19, color: colors.ink }, muted: { color: colors.textDarkSecondary, lineHeight: 22 }, button: { backgroundColor: colors.ink, padding: spacing.lg, borderRadius: radius.md, alignItems: 'center', marginTop: spacing.sm }, stop: { backgroundColor: colors.danger }, buttonText: { color: '#fff', fontWeight: '800', fontSize: 16 } });
