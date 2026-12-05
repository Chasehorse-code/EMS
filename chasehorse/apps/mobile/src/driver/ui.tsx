import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { BRAND } from '../config';

export const colors = {
  brand: BRAND,
  bg: '#F6F4F1',
  card: '#FFFFFF',
  text: '#1B1B1B',
  mute: '#6B6B6B',
  line: '#E6E1DA',
  ok: '#1F8A4C',
  okBg: '#E7F5EC',
  warn: '#B42318',
  warnBg: '#FDECEA',
  info: '#3B4A5A',
  infoBg: '#EEF1F4',
};

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ title, onPress, busy, kind = 'primary', disabled }: {
  title: string; onPress: () => void; busy?: boolean; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean;
}) {
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [styles.btn, styles[kind], off && styles.off, pressed && !off && styles.pressed]}
    >
      {busy ? <ActivityIndicator color={kind === 'secondary' ? colors.text : '#fff'} />
        : <Text style={[styles.btnText, kind === 'secondary' && { color: colors.text }]}>{title}</Text>}
    </Pressable>
  );
}

export function Row({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{String(value)}</Text>
    </View>
  );
}

export function Banner({ tone, title, body }: { tone: 'ok' | 'warn' | 'info'; title: string; body?: string }) {
  const bg = tone === 'ok' ? colors.okBg : tone === 'warn' ? colors.warnBg : colors.infoBg;
  const fg = tone === 'ok' ? colors.ok : tone === 'warn' ? colors.warn : colors.info;
  return (
    <View style={[styles.banner, { backgroundColor: bg, borderColor: fg }]}>
      <Text style={[styles.bannerTitle, { color: fg }]}>{title}</Text>
      {body ? <Text style={[styles.bannerBody, { color: fg }]}>{body}</Text> : null}
    </View>
  );
}

export function formatTime(iso?: string | number | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ago(iso?: string | null): string {
  if (!iso) return 'not yet';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: colors.line, gap: 8 },
  btn: { minHeight: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primary: { backgroundColor: colors.brand },
  secondary: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  danger: { backgroundColor: colors.warn },
  off: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { color: colors.mute, fontSize: 14 },
  rowValue: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  banner: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 4 },
  bannerTitle: { fontSize: 16, fontWeight: '700' },
  bannerBody: { fontSize: 14, lineHeight: 20 },
});
