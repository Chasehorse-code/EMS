import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { activeToken, adoptTracking, reportGps, resumeTracking, syncNow, UserFacingError } from '../driver/tracking';
import { ServerError } from '../driver/api';
import { colors } from '../driver/ui';
import { myTaskLink, myTasks, pickTask, whereAmI, type MyTask } from './leadTasks';

const REFRESH_MS = 5 * 60_000;

type View_ =
  | { kind: 'none' }
  | { kind: 'tracking'; task: MyTask | null; gps: 'ok' | 'gps_off' | 'permission_revoked' }
  | { kind: 'at-site'; task: MyTask }
  | { kind: 'next'; task: MyTask; metres: number | null }
  | { kind: 'needs-permission'; task: MyTask; message: string };

function km(m: number | null): string {
  if (m == null) return '';
  return m < 1000 ? `${Math.round(m)} m away` : `${(m / 1000).toFixed(1)} km away`;
}

function message(e: unknown): string {
  if (e instanceof UserFacingError || e instanceof ServerError) return e.message;
  return 'No internet connection. Try again.';
}

/**
 * Strip above the website for signed-in field workers / on-field leads:
 * - on sign-in it reads the phone's location and finds the task the person is at;
 * - a task in progress is tracked automatically (every 5–10 minutes, screen off or app closed)
 *   until the task is submitted or cancelled on the website; the server then ends the link;
 * - "Sync now" sends a point straight away.
 */
export function LeadBar({ accessToken, onOpenTasks }: { accessToken: string; onOpenTasks: () => void }) {
  const [view, setView] = useState<View_>({ kind: 'none' });
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;

  const start = useCallback(async (task: MyTask) => {
    const link = await myTaskLink(tokenRef.current, task.id);
    await adoptTracking(link.token);
    return link.token;
  }, []);

  const refresh = useCallback(async () => {
    let tasks: MyTask[];
    try {
      tasks = await myTasks(tokenRef.current);
    } catch {
      // Offline or the session just expired: keep whatever tracking runs; it does not need the session.
      const running = await activeToken();
      if (running) setView({ kind: 'tracking', task: null, gps: await resumeTracking(running) });
      return;
    }
    const running = await activeToken();
    const runningTask = running ? tasks.find((t) => t.token === running) ?? null : null;
    if (running) {
      // A trip from Driver mode or one of this person's tasks is already tracked on this phone.
      setView({ kind: 'tracking', task: runningTask, gps: await resumeTracking(running) });
      return;
    }
    const here = await whereAmI();
    const pick = pickTask(tasks, here);
    if (!pick) { setView({ kind: 'none' }); return; }
    if (pick.task.status === 'IN_PROGRESS' || pick.task.tracking_status === 'active') {
      try {
        const token = await start(pick.task);
        setView({ kind: 'tracking', task: { ...pick.task, token, tracking_status: 'active' }, gps: await reportGps(token) });
      } catch (e) {
        setView({ kind: 'needs-permission', task: pick.task, message: message(e) });
      }
      return;
    }
    setView(pick.atSite ? { kind: 'at-site', task: pick.task } : { kind: 'next', task: pick.task, metres: pick.metres });
  }, [start]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { void refresh(); }, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [refresh, accessToken]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('ChaseHorse', message(e)); } finally { setBusy(false); }
  };

  if (view.kind === 'none') return null;
  if ((view.kind === 'next' || view.kind === 'at-site') && dismissed === view.task.id) return null;

  if (view.kind === 'tracking') {
    const warn = view.gps !== 'ok';
    return (
      <View style={[styles.bar, warn ? styles.warn : styles.ok]}>
        <View style={styles.text}>
          <Text style={[styles.title, warn && styles.warnText]} numberOfLines={1}>
            {warn ? (view.gps === 'gps_off' ? 'Location is off: turn it on' : 'Allow location "all the time"') : 'Location sharing on'}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {view.task ? `${view.task.ref} · ${view.task.title}` : 'Until the trip or task is completed'}
          </Text>
        </View>
        {busy ? <ActivityIndicator color={colors.brand} /> : warn ? (
          <Btn label="Fix" onPress={() => void Linking.openSettings()} />
        ) : (
          <Btn label="Sync now" onPress={() => run(async () => {
            const token = await activeToken();
            if (!token) { await refresh(); return; }
            const left = await syncNow(token);
            if (left > 0) Alert.alert('Saved on the phone', `${left} location point(s) will be sent when the network is back.`);
            else Alert.alert('Location sent', 'Your current location was sent to the office.');
            await refresh();
          })} />
        )}
      </View>
    );
  }

  if (view.kind === 'needs-permission') {
    return (
      <View style={[styles.bar, styles.warn]}>
        <View style={styles.text}>
          <Text style={[styles.title, styles.warnText]} numberOfLines={1}>{view.task.ref} in progress: tracking is off</Text>
          <Text style={styles.sub} numberOfLines={2}>{view.message}</Text>
        </View>
        {busy ? <ActivityIndicator color={colors.brand} /> : (
          <Btn label="Turn on" onPress={() => run(async () => { await start(view.task); await refresh(); })} />
        )}
      </View>
    );
  }

  const atSite = view.kind === 'at-site';
  return (
    <View style={[styles.bar, styles.info]}>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {atSite ? `You are at ${view.task.ref}` : `Next task ${view.task.ref}${view.kind === 'next' && view.metres != null ? ` · ${km(view.metres)}` : ''}`}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>{view.task.title}{view.task.address ? ` · ${view.task.address}` : ''}</Text>
      </View>
      {busy ? <ActivityIndicator color={colors.brand} /> : (
        <View style={styles.actions}>
          {atSite ? (
            <Btn label="Start" onPress={() => run(async () => { await start(view.task); await refresh(); onOpenTasks(); })} />
          ) : (
            <Btn label="Open" onPress={onOpenTasks} />
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Hide" hitSlop={10} onPress={() => setDismissed(view.task.id)}>
            <Text style={styles.close}>×</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Btn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.8 }]}>
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1 },
  ok: { backgroundColor: colors.okBg, borderBottomColor: '#BFE3CC' },
  warn: { backgroundColor: colors.warnBg, borderBottomColor: '#F3C2BC' },
  info: { backgroundColor: '#FFF4EE', borderBottomColor: '#F6CDB8' },
  text: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', color: colors.text },
  warnText: { color: colors.warn },
  sub: { fontSize: 12, color: colors.mute, marginTop: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btn: { backgroundColor: colors.brand, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  close: { fontSize: 22, color: colors.mute, paddingHorizontal: 2 },
});
