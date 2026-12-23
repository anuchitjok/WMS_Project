import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Platform, Switch, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import { Colors } from '../src/theme/colors';
import { useAuthStore } from '../src/store/auth.store';
import { Badge } from '../src/components/ui/Badge';
import { ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { BASE_URL, BASE_URL_SOURCE } from '../src/services/api';
import { useScannerStore } from '../src/store/scanner.store';

/**
 * Settings — what the app can actually tell the user and actually change.
 *
 * The API URL is resolved at startup from EXPO_PUBLIC_API_URL or the Expo dev
 * host (see services/api.ts) and is baked into the build, so it is shown with
 * where it came from rather than offered as an editable field that would not
 * take effect.
 *
 * The scanner preferences below are real and persist: they are kept in the
 * secure store and read at boot (see store/scanner.store.ts).
 */
export default function SettingsScreen() {
  const router = useRouter();
  const { user, auth } = useAuthStore();
  const qc = useQueryClient();
  const { prefs, setPref } = useScannerStore();
  const [cooldown, setCooldown] = useState(String(prefs.cooldownMs));

  const rows: { label: string; value: string; tint?: string }[] = [
    { label: 'Version', value: Constants.expoConfig?.version ?? '—' },
    { label: 'SDK', value: Constants.expoConfig?.sdkVersion ?? '—' },
    { label: 'Runtime', value: Constants.appOwnership === 'expo' ? 'Expo Go' : 'Standalone build' },
    { label: 'Platform', value: `${Platform.OS} ${Platform.Version}` },
  ];

  const clearCache = () => {
    Alert.alert(
      'Clear cached data?',
      'Everything the app has read from the server is dropped and fetched again. Nothing on the server changes.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            qc.clear();
            Alert.alert('Cleared', 'Cached data has been dropped. Screens will reload as you open them.');
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title="SETTINGS" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={S.detail} showsVerticalScrollIndicator={false}>
        <Text style={S.sectionTitle}>SIGNED IN AS</Text>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.fullName ?? user?.username ?? 'U').charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.userName}>{user?.fullName ?? user?.username ?? '—'}</Text>
            {user?.email ? <Text style={styles.userEmail}>{user.email}</Text> : null}
            <Text style={styles.userRole}>
              {auth?.roleKey ?? user?.role ?? '—'}
              {user?.department ? ` · ${user.department}` : ''}
            </Text>
          </View>
        </View>

        <Text style={S.sectionTitle}>AUTHORISATION</Text>
        <View style={S.card}>
          <Row
            label="Decided by"
            value={auth ? (auth.rbacAssigned ? 'assigned permissions' : 'legacy role') : 'not loaded'}
          />
          <Row label="Permission codes" value={auth ? String(auth.permissions.length) : '—'} />
          <Row label="Legacy role" value={auth?.role ?? '—'} />
          <Row
            label="Warehouses"
            value={auth?.warehouseIds.length ? `${auth.warehouseIds.length} assigned` : 'all (unscoped)'}
          />
          <Text style={S.note}>
            {auth?.rbacAssigned
              ? 'Your permission codes decide what the app offers; the server checks every write again.'
              : 'You hold no assigned role, so your legacy role decides what the app offers.'}
          </Text>
        </View>

        <Text style={S.sectionTitle}>SERVER</Text>
        <View style={S.card}>
          <Row label="API" value={BASE_URL} />
          <Row label="Resolved from" value={BASE_URL_SOURCE} />
          <Text style={S.note}>
            The address is fixed when the app is built (EXPO_PUBLIC_API_URL), so it cannot be changed from here.
          </Text>
        </View>

        <Text style={S.sectionTitle}>APPLICATION</Text>
        <View style={S.card}>
          {rows.map((r) => (
            <Row key={r.label} label={r.label} value={r.value} />
          ))}
        </View>

        <Text style={S.sectionTitle}>MAINTENANCE</Text>
        <TouchableOpacity style={styles.actionRow} onPress={clearCache} activeOpacity={0.7}>
          <Ionicons name="refresh-outline" size={20} color={Colors.warning} />
          <Text style={[styles.actionLabel, { color: Colors.warning }]}>Clear cached data</Text>
          <Ionicons name="chevron-forward" size={16} color={Colors.text.muted} />
        </TouchableOpacity>

        <Text style={S.sectionTitle}>SCANNER</Text>
        <View style={S.card}>
          <View style={styles.toggleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Vibrate on scan</Text>
              <Text style={S.note}>
                A short buzz for a good scan, a double one for a refusal. More reliable than sound on a loud floor.
              </Text>
            </View>
            <Switch
              value={prefs.haptics}
              onValueChange={(v) => setPref('haptics', v)}
              trackColor={{ false: Colors.surface, true: Colors.cyan }}
              thumbColor={Colors.bg}
            />
          </View>
          <View style={[styles.toggleRow, styles.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Keep the scan field focused</Text>
              <Text style={S.note}>
                A handheld scanner types into whatever field has focus. Leave this on unless you need the keyboard
                somewhere else.
              </Text>
            </View>
            <Switch
              value={prefs.keepFocus}
              onValueChange={(v) => setPref('keepFocus', v)}
              trackColor={{ false: Colors.surface, true: Colors.cyan }}
              thumbColor={Colors.bg}
            />
          </View>
          <View style={[styles.divider, { paddingTop: 14, gap: 8 }]}>
            <Text style={styles.toggleLabel}>Ignore the same code again within</Text>
            <View style={styles.cooldownRow}>
              <TextInput
                style={styles.cooldownInput}
                value={cooldown}
                onChangeText={setCooldown}
                onEndEditing={() => {
                  const n = Number(cooldown);
                  const next = Number.isFinite(n) && n >= 0 ? Math.min(n, 10_000) : prefs.cooldownMs;
                  setPref('cooldownMs', next);
                  setCooldown(String(next));
                }}
                keyboardType="number-pad"
              />
              <Text style={styles.unit}>ms</Text>
            </View>
            <Text style={S.note}>
              A held trigger fires repeatedly. 0 turns suppression off — set that when counting identical units one
              by one.
            </Text>
          </View>
        </View>

        <View style={styles.pending}>
          <Badge label="coming next" variant="info" />
          <Text style={S.note}>
            Language follows with the translations; an audible beep needs an audio package and a sound file, which
            this project does not carry (see docs/SCANNING.md).
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue} numberOfLines={2}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  profileCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, borderRadius: 12,
    padding: 16, borderWidth: 1, borderColor: Colors.border, gap: 16,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,229,255,0.15)',
    borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: Colors.cyan, fontSize: 24, fontWeight: '800' },
  userName: { color: Colors.text.primary, fontSize: 16, fontWeight: '700' },
  userEmail: { color: Colors.text.secondary, fontSize: 13 },
  userRole: { color: Colors.text.muted, fontSize: 12 },
  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
    paddingVertical: 9, gap: 16,
  },
  infoLabel: { color: Colors.text.secondary, fontSize: 13 },
  infoValue: { color: Colors.text.primary, fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  actionRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.card,
    borderRadius: 10, padding: 16, borderWidth: 1, borderColor: Colors.border,
  },
  actionLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  pending: { gap: 8, marginTop: 8, alignItems: 'flex-start' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 14 },
  toggleLabel: { color: Colors.text.primary, fontSize: 15, fontWeight: '600' },
  divider: { borderTopWidth: 1, borderTopColor: Colors.border },
  cooldownRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cooldownInput: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 18, fontWeight: '700', textAlign: 'center', height: 52, width: 110,
  },
  unit: { color: Colors.text.secondary, fontSize: 14 },
});
