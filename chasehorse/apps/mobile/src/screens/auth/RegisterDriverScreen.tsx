import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { Input } from '../../components/ui';
import { spacing, radius } from '../../theme';

/** Truck driver sign-up. The transporter then confirms the driver in the website. */
export function RegisterDriverScreen({ onBackToLogin }: { onBackToLogin: () => void }) {
  const { registerDriver, loading } = useAuth();
  const { colors } = useTheme();
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      const res = await registerDriver(form);
      if (res.needsEmailVerification) {
        Alert.alert('Check your email', `We sent a confirmation link to ${res.email}. Open it, then sign in.`);
        onBackToLogin();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl }} keyboardShouldPersistTaps="handled">
        <Text style={[styles.h1, { color: colors.text }]}>Truck driver sign-up</Text>
        <Text style={[styles.note, { color: colors.textSecondary }]}>
          Use the mobile number your transporter has for you. After signing up, your transporter confirms you and your trips appear in the app.
        </Text>
        <Input label="Full name" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoCapitalize="words" />
        <Input label="Mobile number" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad" />
        <Input label="Email" value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} keyboardType="email-address" autoCapitalize="none" />
        <Input label="Password (8+ characters)" value={form.password} onChangeText={(v) => setForm({ ...form, password: v })} isPassword />
        {error && <Text style={[styles.note, { color: colors.danger }]}>{error}</Text>}
        <TouchableOpacity style={[styles.btn, { backgroundColor: colors.accent }]} onPress={submit} disabled={loading}>
          <Text style={styles.btnText}>{loading ? 'Creating account…' : 'Create driver account'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onBackToLogin} style={{ alignSelf: 'center', padding: spacing.md, marginTop: spacing.md }}>
          <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Back to sign in</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 24, fontWeight: '800', marginBottom: spacing.sm },
  note: { fontSize: 14, lineHeight: 20, marginBottom: spacing.lg },
  btn: { borderRadius: radius.md, padding: spacing.md, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
