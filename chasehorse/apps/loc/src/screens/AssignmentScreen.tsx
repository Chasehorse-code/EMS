import React, { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Image, Linking, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { getAssignment, ServerError, verifyAssignment, type Assignment } from '../api';
import { distanceM } from '../policy';
import * as queue from '../queue';
import { completeAndStop, resumeTracking, startTracking, syncClosed, UserFacingError } from '../tracking';
import { ago, Banner, Button, Card, colors, formatTime, Row } from '../ui';

const REFRESH_MS = 30_000;
type Gps = 'ok' | 'gps_off' | 'permission_revoked';

function errorText(e: unknown): string {
  if (e instanceof UserFacingError || e instanceof ServerError) return e.message;
  return 'No internet connection. Check your network and try again.';
}

export function AssignmentScreen({ token, notice, onInvalid }: { token: string; notice: string; onInvalid: () => void }) {
  const [assignment, setAssignment] = useState<Assignment | null | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [gps, setGps] = useState<Gps>('ok');
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState<'start' | 'complete' | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [code, setCode] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [busyVerify, setBusyVerify] = useState(false);
  // Live distance from this phone to the delivery location (km), refreshed with the assignment.
  const [liveKm, setLiveKm] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const a = await getAssignment(token);
      setAssignment(a);
      setLoadError('');
      if (a?.status === 'active') {
        setGps(await resumeTracking(token));
        const d = a.details;
        if (a.kind === 'trip' && d.to_lat != null && d.to_lon != null) {
          const here = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }).catch(() => null);
          setLiveKm(here ? distanceM({ lat: here.coords.latitude, lon: here.coords.longitude, t: 0 }, { lat: d.to_lat, lon: d.to_lon, t: 0 }) / 1000 : null);
        }
      }
      else if (a && (a.status === 'completed' || a.status === 'cancelled')) await syncClosed(token);
    } catch (e) {
      // Offline: keep showing what we have; tracking keeps running in the background regardless.
      setLoadError(errorText(e));
    }
    setPending(await queue.pendingCount(token).catch(() => 0));
  }, [token]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { void refresh(); }, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [refresh]);

  const start = async () => {
    setBusy('start');
    try {
      setAssignment(await startTracking(token));
      setGps('ok');
    } catch (e) {
      Alert.alert('Could not start', errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    setBusyVerify(true);
    setVerifyError('');
    try {
      setAssignment(await verifyAssignment(token, code));
      setCode('');
    } catch (e) {
      setVerifyError(errorText(e));
      void refresh();
    } finally {
      setBusyVerify(false);
    }
  };

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { Alert.alert('Camera needed', 'Allow the camera to take the proof photo.'); return; }
    const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5, allowsEditing: false, exif: false });
    if (!shot.canceled && shot.assets[0]) setPhoto(shot.assets[0].uri);
  };

  const complete = async () => {
    if (!photo) return;
    setBusy('complete');
    try {
      setAssignment(await completeAndStop(token, photo, note));
      setPhoto(null);
      setNote('');
    } catch (e) {
      Alert.alert('Could not complete', errorText(e));
    } finally {
      setBusy(null);
    }
  };

  const fixGps = async () => {
    if (gps === 'permission_revoked') { await Linking.openSettings(); return; }
    try { await Location.enableNetworkProviderAsync(); } catch { /* declined */ }
    void refresh();
  };

  if (assignment === undefined) {
    return (
      <View style={styles.center}>
        {loadError ? (
          <>
            <Banner tone="warn" title="Could not load the assignment" body={loadError} />
            <Button title="Try again" onPress={() => void refresh()} />
          </>
        ) : <Text style={styles.mute}>Loading assignment…</Text>}
      </View>
    );
  }

  if (assignment === null) {
    return (
      <View style={styles.center}>
        <Banner tone="warn" title="Link not valid" body="This assignment link is not valid any more. Ask your dispatcher for a new link." />
        <Button title="Enter another link" kind="secondary" onPress={onInvalid} />
      </View>
    );
  }

  const d = assignment.details;
  const isTrip = assignment.kind === 'trip';
  const title = isTrip ? `${d.from_name ?? ''} → ${d.to_name ?? ''}` : d.title ?? 'Field assignment';
  // Trips: Finish unlocks near the delivery location (phone GPS, else the last location the server has),
  // or once the trip was marked arrived. The server checks the same rule again on submit.
  const radius = d.finish_radius_km ?? 30;
  const kmLeft = liveKm ?? d.km_to_destination ?? null;
  const canFinish = !isTrip || d.trip_status === 'arrived' || (kmLeft != null ? kmLeft <= radius : !!d.can_finish);

  return (
    <ScrollView
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}
    >
      <Text style={styles.brand}>Chasehorse Loc</Text>
      {notice ? <Banner tone="info" title="Finish this assignment first" body={notice} /> : null}
      {loadError && assignment ? <Banner tone="info" title="Offline" body="Location is saved on your phone and sent when the network is back." /> : null}

      <Card>
        <Text style={styles.ref}>{isTrip ? 'Trip' : 'Field task'} {d.ref ?? ''}</Text>
        <Text style={styles.title}>{title}</Text>
        {!isTrip && d.description ? <Text style={styles.mute}>{d.description}</Text> : null}
        <Row label="Assigned to" value={assignment.assignee_name} />
        <Row label="Vehicle" value={d.vehicle_no} />
        <Row label="Material" value={d.material} />
        <Row label="Distance" value={d.distance_km ? `${Math.round(d.progress_km ?? 0)} / ${Math.round(d.distance_km)} km` : null} />
        <Row label="Pickup" value={formatTime(d.pickup_at)} />
        <Row label="Expected arrival" value={formatTime(d.planned_arrival)} />
        <Row label="Address" value={d.address} />
        <Row label="Due" value={formatTime(d.due_at)} />
        {d.to_lat != null && d.to_lon != null ? (
          <Button title="Directions" kind="secondary" onPress={() => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${d.to_lat},${d.to_lon}`)} />
        ) : null}
      </Card>

      {assignment.status === 'pending' && assignment.needs_verification && (
        <Card>
          <Text style={styles.h}>Verify it is you</Text>
          {assignment.verify_locked ? (
            <Text style={styles.mute}>Too many wrong tries. Ask your transporter to send the trip link again.</Text>
          ) : (
            <>
              <Text style={styles.mute}>Enter the last 4 digits of your mobile number (the number your transporter gave for this trip).</Text>
              <TextInput
                value={code}
                onChangeText={(v) => { setCode(v.replace(/\D/g, '').slice(0, 4)); setVerifyError(''); }}
                placeholder="• • • •"
                keyboardType="number-pad"
                maxLength={4}
                style={[styles.input, styles.code]}
              />
              {verifyError ? <Text style={styles.err}>{verifyError}</Text> : null}
              <Button title="Verify" onPress={verify} busy={busyVerify} disabled={code.length !== 4} />
            </>
          )}
        </Card>
      )}

      {assignment.status === 'pending' && !assignment.needs_verification && (
        <Card>
          <Text style={styles.h}>Start the assignment</Text>
          <Text style={styles.mute}>
            Location must stay on until you complete the assignment. Choose "Allow all the time" when asked, so tracking
            continues when the screen is off. A location point is sent every 5–10 minutes.
          </Text>
          <Button title="Turn on location & start" onPress={start} busy={busy === 'start'} />
        </Card>
      )}

      {assignment.status === 'active' && (
        <>
          {gps === 'ok' ? (
            <Banner tone="ok" title="Tracking on" body={`Last location sent ${ago(assignment.last_ping_at)}${pending > 0 ? ` · ${pending} waiting for network` : ''}. Keep location on until you complete the assignment.`} />
          ) : (
            <>
              <Banner
                tone="warn"
                title={gps === 'gps_off' ? 'Location is off' : 'Location permission removed'}
                body={gps === 'gps_off'
                  ? 'Dispatch has been told your location is off. Turn it back on now. You cannot finish the assignment without it.'
                  : 'Set location to "Allow all the time" for Chasehorse Loc. Dispatch has been told tracking stopped.'}
              />
              <Button title={gps === 'gps_off' ? 'Turn on location' : 'Open settings'} kind="danger" onPress={fixGps} />
            </>
          )}

          <Card>
            <Text style={styles.h}>{isTrip ? 'Finish the trip' : 'Complete the assignment'}</Text>
            {isTrip && kmLeft != null ? (
              <Row label="To delivery" value={`${Math.round(kmLeft)} km to ${d.to_name ?? 'the delivery location'}`} />
            ) : null}
            {!canFinish ? (
              <Banner
                tone="info"
                title="Finish unlocks at the delivery location"
                body={`You can upload the POD and finish when you are within ${Math.round(radius)} km of ${d.to_name ?? 'the delivery location'}. Keep driving with location on.`}
              />
            ) : (
              <Text style={styles.mute}>
                {isTrip ? 'Take a photo of the signed POD / delivery.' : 'Take a photo of the finished work.'} Location sharing stops after you submit.
              </Text>
            )}
            {canFinish && photo ? <Image source={{ uri: photo }} style={styles.photo} /> : null}
            {canFinish ? <Button title={photo ? 'Retake photo' : 'Take POD photo'} kind="secondary" onPress={takePhoto} /> : null}
            {canFinish && photo ? (
              <>
                <TextInput value={note} onChangeText={setNote} placeholder="Note (optional)" style={styles.input} multiline />
                <Button title={isTrip ? 'Submit POD & finish trip' : 'Submit & stop tracking'} onPress={complete} busy={busy === 'complete'} disabled={gps !== 'ok'} />
              </>
            ) : null}
          </Card>
        </>
      )}

      {assignment.status === 'completed' && (
        <Banner tone="ok" title="Assignment completed" body={`Completed ${formatTime(assignment.completed_at)}. Location sharing is off. You can close the app.`} />
      )}
      {assignment.status === 'cancelled' && (
        <Banner tone="info" title={assignment.cancel_reason ? 'Driver changed' : 'Assignment cancelled'} body={`${assignment.cancel_reason ?? 'Dispatch cancelled this assignment.'} Location sharing is off.`} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, gap: 14, paddingBottom: 40 },
  center: { flex: 1, justifyContent: 'center', padding: 16, gap: 14 },
  brand: { fontSize: 22, fontWeight: '800', color: colors.brand, marginTop: 8 },
  ref: { fontSize: 13, color: colors.mute, fontWeight: '600', textTransform: 'uppercase' },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  h: { fontSize: 17, fontWeight: '700', color: colors.text },
  mute: { fontSize: 14, color: colors.mute, lineHeight: 20 },
  photo: { width: '100%', height: 220, borderRadius: 10, backgroundColor: colors.line },
  code: { minHeight: 0, fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' },
  err: { color: colors.warn, fontSize: 13 },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, minHeight: 56, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
});
