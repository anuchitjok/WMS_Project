import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors } from '../../src/theme/colors';
import { FulfillmentCard } from '../../src/components/warehouse/FulfillmentCard';
import { useFulfillmentList } from '../../src/hooks/use-fulfillment';
import { useRefresh } from '../../src/hooks/use-refresh';
import { useAuthStore } from '../../src/store/auth.store';
import { qk } from '../../src/lib/query-keys';
import { EmptyState, ErrorState, InlineError, LoadingState, NoAccessState } from '../../src/components/ui/QueryStates';
import type { FulfillmentStatus } from '../../src/types/api';

/** The states a worker on the floor filters by, in the order work flows. */
const FILTERS: { label: string; status?: FulfillmentStatus }[] = [
  { label: 'Open' },
  { label: 'Allocated', status: 'ALLOCATED' },
  { label: 'Picking', status: 'PICKING' },
  { label: 'Packing', status: 'PACKING' },
  { label: 'Problems', status: 'SHORT_PICK' },
];

export default function TasksScreen() {
  const router = useRouter();
  const can = useAuthStore((s) => s.can);
  const [active, setActive] = useState(0);

  const params = FILTERS[active].status ? { status: FILTERS[active].status } : {};
  const { data, error, fetchStatus, refetch } = useFulfillmentList(params);
  const { refreshing, onRefresh } = useRefresh([qk.fulfillment.list(params)]);

  if (!can('fulfillment')) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header />
        <NoAccessState what="picking and packing tasks" />
      </SafeAreaView>
    );
  }

  const tabs = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
      {FILTERS.map((f, i) => (
        <TouchableOpacity
          key={f.label}
          onPress={() => setActive(i)}
          style={[styles.tab, i === active && styles.tabOn]}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabLabel, i === active && styles.tabLabelOn]}>{f.label}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  if (data === undefined) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header />
        {tabs}
        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : fetchStatus === 'paused' ? (
          <EmptyState icon="wifi-outline" title="No connection" hint="Tasks will load once the device is back on the network." />
        ) : (
          <LoadingState label="Loading tasks…" />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header count={data.length} />
      {tabs}
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      <FlatList
        data={data}
        keyExtractor={(t) => t.id}
        contentContainerStyle={data.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={
          <EmptyState
            icon="checkmark-done-outline"
            title="Nothing here"
            hint={`No ${FILTERS[active].label.toLowerCase()} tasks for your warehouses right now.`}
          />
        }
        renderItem={({ item }) => (
          <FulfillmentCard
            task={item}
            onPress={() =>
              router.push(
                item.status === 'PACKING' || item.status === 'PICKED'
                  ? { pathname: '/packing', params: { taskId: item.id } }
                  : { pathname: '/picking', params: { taskId: item.id } },
              )
            }
          />
        )}
      />
    </SafeAreaView>
  );
}

const Header: React.FC<{ count?: number }> = ({ count }) => (
  <View style={styles.header}>
    <Text style={styles.title}>MY TASKS</Text>
    {count !== undefined ? <Text style={styles.count}>{count}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
  },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  count: { color: Colors.text.muted, fontSize: 13, fontWeight: '700' },
  tabs: { paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  tab: {
    paddingHorizontal: 16, height: 38, borderRadius: 19, justifyContent: 'center',
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
  },
  tabOn: { backgroundColor: 'rgba(0,229,255,0.12)', borderColor: 'rgba(0,229,255,0.4)' },
  tabLabel: { color: Colors.text.secondary, fontSize: 13, fontWeight: '600' },
  tabLabelOn: { color: Colors.cyan },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  listEmpty: { flexGrow: 1 },
});
