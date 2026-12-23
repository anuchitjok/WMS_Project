import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Colors } from '../../src/theme/colors';
import { OfflineBanner } from '../../src/components/ui/OfflineBanner';
import { useAuthStore } from '../../src/store/auth.store';
import { authService } from '../../src/services/auth.service';
import type { AccessKey } from '../../src/lib/access';

/**
 * The menu, with the permission the backend checks for each entry. An item the
 * signed-in user cannot use is left out rather than shown and then refused.
 *
 * `readOnly` marks a screen whose write path is retired (410 Gone): Cycle Count
 * can only be looked at now, and the label says so instead of implying a
 * worker can count something.
 */
const MENU_SECTIONS: {
  title: string;
  items: {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    route: Href;
    color: string;
    access?: AccessKey;
    readOnly?: boolean;
  }[];
}[] = [
  {
    title: 'WAREHOUSE OPERATIONS',
    items: [
      { label: 'Receiving', icon: 'download-outline', route: '/receiving', color: Colors.teal, access: 'receiving' },
      { label: 'Putaway', icon: 'archive-outline', route: '/putaway', color: Colors.blue, access: 'putaway' },
      { label: 'Picking', icon: 'hand-left-outline', route: '/picking', color: Colors.warning, access: 'fulfillment' },
      { label: 'Relocate stock', icon: 'swap-horizontal-outline', route: '/transfer', color: Colors.info, access: 'relocationRequest' },
    ],
  },
  {
    title: 'QUALITY & COMPLIANCE',
    items: [
      { label: 'Cycle Count (view only)', icon: 'calculator-outline', route: '/cycle-count', color: Colors.cyan, access: 'cycleCount', readOnly: true },
      { label: 'DOA / RTV', icon: 'alert-circle-outline', route: '/doa-rtv', color: Colors.error, access: 'doa' },
      { label: 'Approval Queue', icon: 'checkmark-circle-outline', route: '/approval', color: Colors.success, access: 'approvalDecide' },
    ],
  },
  {
    title: 'SHIPPING',
    items: [
      { label: 'Packing', icon: 'cube-outline', route: '/packing', color: Colors.cyan, access: 'fulfillment' },
      { label: 'Handover', icon: 'paper-plane-outline', route: '/handover', color: Colors.teal, access: 'fulfillment' },
      { label: 'Notifications', icon: 'notifications-outline', route: '/notifications', color: Colors.warning },
    ],
  },
  {
    title: 'THIS DEVICE',
    items: [
      // Everything in here is work the server has not accepted yet, so it is
      // reachable from the menu and not only from the banner.
      { label: 'Scan queue', icon: 'cloud-upload-outline', route: '/outbox', color: Colors.info },
    ],
  },
];

export default function MoreScreen() {
  const router = useRouter();
  const { user, auth, logout, can } = useAuthStore();

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive', onPress: async () => {
          try {
            await authService.logout();
          } finally {
            logout();
            router.replace('/(auth)/login');
          }
        }
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <OfflineBanner />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>MORE</Text>

        {/* User Card */}
        <View style={styles.userCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user?.fullName ?? user?.username ?? 'U').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user?.fullName ?? user?.username ?? 'Operator'}</Text>
            <Text style={styles.userRole}>{auth?.roleKey ?? user?.role ?? '—'}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/settings')}>
            <Ionicons name="settings-outline" size={22} color={Colors.text.muted} />
          </TouchableOpacity>
        </View>

        {MENU_SECTIONS.map((section) => {
          const items = section.items.filter((i) => !i.access || can(i.access));
          if (!items.length) return null;
          return (
            <View key={section.title} style={styles.section}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <View style={styles.sectionCard}>
                {items.map((item, idx) => (
                  <TouchableOpacity
                    key={item.label}
                    style={[styles.menuItem, idx < items.length - 1 && styles.menuItemBorder]}
                    onPress={() => router.push(item.route)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.menuIcon, { backgroundColor: `${item.color}15` }]}>
                      <Ionicons name={item.icon} size={20} color={item.color} />
                    </View>
                    <Text style={styles.menuLabel}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={18} color={Colors.text.muted} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          );
        })}

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutLabel}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingHorizontal: 20, paddingBottom: 40 },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1, paddingTop: 16, marginBottom: 16 },
  userCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: Colors.border, gap: 14, marginBottom: 24 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,229,255,0.15)', borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: Colors.cyan, fontSize: 20, fontWeight: '800' },
  userName: { color: Colors.text.primary, fontSize: 16, fontWeight: '700' },
  userRole: { color: Colors.text.muted, fontSize: 12, marginTop: 2 },
  section: { marginBottom: 20 },
  sectionTitle: { color: Colors.text.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 10 },
  sectionCard: { backgroundColor: Colors.card, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  menuItemBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  menuIcon: { width: 36, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  menuLabel: { flex: 1, color: Colors.text.primary, fontSize: 15, fontWeight: '600' },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16, backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)', marginTop: 8 },
  logoutLabel: { color: Colors.error, fontSize: 15, fontWeight: '700' },
});
