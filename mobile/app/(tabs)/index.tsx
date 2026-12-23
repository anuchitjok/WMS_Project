import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Colors } from '../../src/theme/colors';
import { KPICard } from '../../src/components/warehouse/KPICard';
import { useAuthStore } from '../../src/store/auth.store';
import { useDashboardStats } from '../../src/hooks/use-dashboard';
import { usePutawayPending } from '../../src/hooks/use-putaway';
import { useRefresh } from '../../src/hooks/use-refresh';
import { qk } from '../../src/lib/query-keys';
import { ErrorState, InlineError, LoadingState } from '../../src/components/ui/QueryStates';
import type { AccessKey } from '../../src/lib/access';

/**
 * Quick actions, each tied to the permission the backend will check.
 *
 * Count and Transfer are deliberately absent. The cycle-count and stock-transfer
 * write endpoints answer 410 Gone (@Retired), so a tile for them would lead a
 * worker into a dead end. Moving stock is a relocation request instead.
 */
const QUICK_ACTIONS: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: Href;
  color: string;
  access: AccessKey;
}[] = [
  { label: 'Receive', icon: 'download-outline', route: '/receiving', color: Colors.teal, access: 'receiving' },
  { label: 'Putaway', icon: 'archive-outline', route: '/putaway', color: Colors.blue, access: 'putaway' },
  { label: 'Pick', icon: 'hand-left-outline', route: '/picking', color: Colors.warning, access: 'fulfillment' },
  { label: 'Pack', icon: 'cube-outline', route: '/packing', color: Colors.cyan, access: 'fulfillment' },
  { label: 'Relocate', icon: 'swap-horizontal-outline', route: '/transfer', color: Colors.info, access: 'relocationRequest' },
  { label: 'DOA/RTV', icon: 'alert-circle-outline', route: '/doa-rtv', color: Colors.error, access: 'doa' },
];

export default function DashboardScreen() {
  const router = useRouter();
  const { user, can } = useAuthStore();

  const stats = useDashboardStats();
  const putaway = usePutawayPending();
  const { refreshing, onRefresh } = useRefresh([qk.dashboard.stats(undefined), qk.putaway.pending()]);

  const allowed = QUICK_ACTIONS.filter((a) => can(a.access));

  if (stats.data === undefined) {
    if (stats.error) {
      return (
        <SafeAreaView style={styles.safe} edges={['top']}>
          <ErrorState error={stats.error} onRetry={stats.refetch} />
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <LoadingState label="Loading today's figures…" />
      </SafeAreaView>
    );
  }

  const totals = stats.data.totals;
  const byStatus = new Map(stats.data.stockByStatus.map((r) => [r.status, r._count._all]));
  const quarantined = (byStatus.get('QUARANTINE') ?? 0) + (byStatus.get('DAMAGED') ?? 0) + (byStatus.get('DOA') ?? 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Signed in as</Text>
            <Text style={styles.username} numberOfLines={1}>
              {user?.fullName ?? user?.username ?? 'Operator'}
            </Text>
          </View>
          <TouchableOpacity style={styles.notifBtn} onPress={() => router.push('/notifications')}>
            <Ionicons name="notifications-outline" size={24} color={Colors.text.primary} />
          </TouchableOpacity>
        </View>

        {stats.error ? <InlineError error={stats.error} onRetry={stats.refetch} /> : null}

        <Text style={styles.sectionTitle}>STOCK ON HAND</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpiScroll}>
          <KPICard
            label="Available units"
            value={totals.availableStock}
            color={Colors.success}
            icon={<Ionicons name="checkmark-circle-outline" size={16} color={Colors.success} />}
          />
          <KPICard
            label="Stock rows"
            value={totals.totalStock}
            color={Colors.cyan}
            icon={<Ionicons name="cube-outline" size={16} color={Colors.cyan} />}
          />
          <KPICard
            label="Awaiting putaway"
            value={putaway.data?.length ?? 0}
            color={Colors.blue}
            icon={<Ionicons name="archive-outline" size={16} color={Colors.blue} />}
          />
          <KPICard
            label="Held / damaged"
            value={quarantined}
            color={Colors.warning}
            icon={<Ionicons name="warning-outline" size={16} color={Colors.warning} />}
          />
          <KPICard
            label="Open requests"
            value={totals.pendingRequests}
            color={Colors.info}
            icon={<Ionicons name="document-text-outline" size={16} color={Colors.info} />}
          />
        </ScrollView>

        <Text style={styles.sectionTitle}>QUICK ACTIONS</Text>
        {allowed.length ? (
          <View style={styles.actionGrid}>
            {allowed.map((a) => (
              <TouchableOpacity
                key={a.label}
                style={styles.action}
                onPress={() => router.push(a.route)}
                activeOpacity={0.8}
              >
                <View style={[styles.actionIcon, { backgroundColor: `${a.color}1A`, borderColor: `${a.color}55` }]}>
                  <Ionicons name={a.icon} size={26} color={a.color} />
                </View>
                <Text style={styles.actionLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <Text style={styles.noActions}>
            Your account has no warehouse operations enabled. Ask a supervisor if you expected some.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  scroll: { paddingBottom: 32 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 18,
  },
  greeting: { color: Colors.text.secondary, fontSize: 13 },
  username: { color: Colors.text.primary, fontSize: 22, fontWeight: '800' },
  notifBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.surface,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.border,
  },
  sectionTitle: {
    color: Colors.text.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2,
    paddingHorizontal: 20, marginTop: 8, marginBottom: 10,
  },
  kpiScroll: { paddingHorizontal: 16, gap: 10, paddingBottom: 8 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 12 },
  action: {
    width: '30%', alignItems: 'center', gap: 8, paddingVertical: 14,
    backgroundColor: Colors.card, borderRadius: 12, borderWidth: 1, borderColor: Colors.border,
  },
  actionIcon: {
    width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },
  actionLabel: { color: Colors.text.primary, fontSize: 12, fontWeight: '600' },
  noActions: {
    color: Colors.text.secondary, fontSize: 13, lineHeight: 19,
    paddingHorizontal: 20, paddingVertical: 12,
  },
});
