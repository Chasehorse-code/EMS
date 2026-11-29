import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { spacing, radius } from '../theme';
import { platform, PlatformError, type Freshness, type WorkSession } from './platformClient';
import { ensurePermissions, openSettings, pendingCount, reconcile, startSharing, stopSharing } from './tracking';
import { useDevice } from './useDevice';

const FRESHNESS_TEXT: Record<Freshness, string> = {
  FRESH: 'Location is live',
  STALE: 'Location is a few minutes old',
  OFFLINE: 'Location is not reaching us',
  UNKNOWN: 'Waiting for the first location',
};

/**
 * One card for "share my location": EMS workers going available, or a driver tracking a trip.
 * Explains every blocker in plain words (phone not approved, permission missing, offline) and
 * always offers a way out.
 */
export function SharingCard({ module, tripId, tripLabel, onChange }: {
  module: 'EMS' | 'TMS';
  tripId?: number;
  tripLabel?: string;
  onChange?: (session: WorkSession | null) => void;
}) {
  const { colors } = useTheme();
  const { device, approved, error: deviceError, refresh: refreshDevice } = useDevice(true);
  const [session, setSession] = useState<WorkSession | null>(null);
  const [freshness, setFreshness] = useState<Freshness | null>(null);
  const [queued, setQueued] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const mine = session && session.module === module && (module === 'EMS' || session.tripId === tripId);

  const refresh = useCallback(async () => {
    const s = await reconcile().catch(() => null);
    setSession(s);
    onChangeRef.current?.(s);
    setQueued(await pendingCount().catch(() => 0));
    try {
      setFreshness((await platform.myLocation()).freshness);
    } catch { /* offline */ }
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    const timer = setInterval(refresh, 60_000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [refresh]);

  const start = async () => {
    setMessage(null);
    setNeedsSettings(false);
    if (!approved) {
      await refreshDevice();
      return;
    }
    const perm = await ensurePermissions();
    if (perm === 'services-off') {
      setMessage('Turn on Location in your phone settings, then try again.');
      setNeedsSettings(true);
      return;
    }
    if (perm === 'denied') {
      setMessage('Chasehorse needs your location to share it. Allow location in Settings → Apps → Chasehorse → Permissions.');
      setNeedsSettings(true);
      return;
    }
    if (perm === 'foreground-only') {
      setMessage('Choose "Allow all the time" for location so sharing keeps working when the screen is off.');
      setNeedsSettings(true);
      return;
    }
    setBusy(true);
    try {
      const s = await startSharing(module, tripId);
      setSession(s);
      onChangeRef.current?.(s);
      await refresh();
    } catch (e) {
      setMessage(e instanceof PlatformError || e instanceof Error ? e.message : 'Could not start sharing');
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await stopSharing('STOPPED_BY_USER');
      setSession(null);
      onChangeRef.current?.(null);
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const tint = mine ? (freshness === 'FRESH' ? colors.success : freshness === 'OFFLINE' ? colors.danger : colors.warning) : colors.textMuted;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: tint }]} />
        <Text style={[styles.title, { color: colors.text }]}>
          {module === 'EMS' ? (mine ? 'You are available for tasks' : 'You are offline') : mine ? `Tracking ${tripLabel ?? ''}` : `Start tracking ${tripLabel ?? ''}`}
        </Text>
      </View>

      {!device && !deviceError && <ActivityIndicator style={{ marginTop: spacing.sm }} />}
      {deviceError && <Text style={[styles.note, { color: colors.danger }]}>{deviceError}</Text>}
      {device && device.status === 'PENDING' && (
        <Text style={[styles.note, { color: colors.warning }]}>
          This is a new phone. Your manager must approve it before you can share location. We have told them.
        </Text>
      )}
      {device && (device.status === 'REJECTED' || device.status === 'REVOKED') && (
        <Text style={[styles.note, { color: colors.danger }]}>
          This phone is not approved for your account{device.decidedReason ? ` (${device.decidedReason})` : ''}. Contact your manager.
        </Text>
      )}

      {mine && freshness && <Text style={[styles.note, { color: colors.textSecondary }]}>{FRESHNESS_TEXT[freshness]}</Text>}
      {mine && queued > 0 && (
        <Text style={[styles.note, { color: colors.textSecondary }]}>{queued} location{queued === 1 ? '' : 's'} waiting for network — they will send automatically.</Text>
      )}
      {!mine && approved && (
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          {module === 'EMS'
            ? 'Go available to see tasks within 100 km. Your location is shared only while you are available.'
            : 'Your location is shared with your transporter and Chasehorse only while this trip is being tracked.'}
        </Text>
      )}
      {message && <Text style={[styles.note, { color: colors.danger }]}>{message}</Text>}

      <View style={styles.actions}>
        {needsSettings && (
          <TouchableOpacity style={[styles.btn, { borderColor: colors.border }]} onPress={openSettings}>
            <Text style={[styles.btnText, { color: colors.text }]}>Open settings</Text>
          </TouchableOpacity>
        )}
        {mine ? (
          <TouchableOpacity style={[styles.btn, { borderColor: colors.danger }]} onPress={stop} disabled={busy}>
            <Text style={[styles.btnText, { color: colors.danger }]}>{busy ? 'Stopping…' : module === 'EMS' ? 'Go offline' : 'Stop tracking'}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.btn, styles.primary, { backgroundColor: approved ? colors.accent : colors.border }]}
            onPress={start}
            disabled={busy}
          >
            <Text style={[styles.btnText, { color: '#fff' }]}>
              {busy ? 'Starting…' : !approved ? 'Check approval' : module === 'EMS' ? 'Go available' : 'Start tracking'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.lg, marginBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: spacing.sm },
  title: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  note: { fontSize: 13, lineHeight: 19, marginTop: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  btn: { borderWidth: 1, borderRadius: radius.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, minHeight: 48, justifyContent: 'center' },
  primary: { borderWidth: 0 },
  btnText: { fontSize: 15, fontWeight: '700' },
});
