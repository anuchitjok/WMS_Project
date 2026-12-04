import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../src/theme/colors';
import { Badge } from '../../src/components/ui/Badge';
import { useInventoryList } from '../../src/hooks/use-inventory';
import { useDebounced } from '../../src/hooks/use-debounced';
import { useRefresh } from '../../src/hooks/use-refresh';
import { qk } from '../../src/lib/query-keys';
import { rowsOf, type StockStatus } from '../../src/types/api';
import { locationLabel, type StockItem } from '../../src/types/entities';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../../src/components/ui/QueryStates';

const PAGE_SIZE = 25;

/**
 * Inventory inquiry — read only.
 *
 * The search runs on the server (StockFilterDto.search), not over a page of
 * rows already fetched: a warehouse holds far more stock than one page, and
 * filtering locally would quietly miss most of it.
 *
 * There are no edit controls because the backend has none to offer: stock
 * status and location writes answer 410 Gone (see inventory.service.ts).
 */
export default function InventoryScreen() {
  // The Scan screen hands a resolved code over as `search`, so a scan can end
  // in this list without the worker retyping it.
  const params = useLocalSearchParams<{ search?: string }>();
  const [search, setSearch] = useState(params.search ?? '');
  useEffect(() => {
    if (params.search) setSearch(params.search);
  }, [params.search]);
  const query = useDebounced(search.trim());
  const filter = { search: query || undefined, limit: PAGE_SIZE, page: 1 };

  const { data, error, isLoading, fetchStatus, refetch } = useInventoryList(filter);
  const { refreshing, onRefresh } = useRefresh([qk.inventory.list(filter as Record<string, unknown>)]);

  const rows = rowsOf<StockItem>(data as never);
  const total = (data as { total?: number } | undefined)?.total;

  if (data === undefined) {
    if (error) return <Shell search={search} setSearch={setSearch}><ErrorState error={error} onRetry={refetch} /></Shell>;
    if (fetchStatus === 'paused') {
      return (
        <Shell search={search} setSearch={setSearch}>
          <EmptyState icon="wifi-outline" title="No connection" hint="Inventory will load when the device is back on the network." />
        </Shell>
      );
    }
    return <Shell search={search} setSearch={setSearch}><LoadingState label="Loading stock…" /></Shell>;
  }

  return (
    <Shell search={search} setSearch={setSearch} total={total} searching={isLoading}>
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        contentContainerStyle={rows.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={
          query ? (
            <EmptyState
              icon="search-outline"
              title="Nothing matches that"
              hint={`No stock found for "${query}".`}
              actionLabel="CLEAR SEARCH"
              onAction={() => setSearch('')}
            />
          ) : (
            <EmptyState icon="cube-outline" title="No stock here" hint="This warehouse has no stock rows yet." />
          )
        }
        renderItem={({ item }) => <StockRow item={item} />}
      />
    </Shell>
  );
}

const StockRow: React.FC<{ item: StockItem }> = ({ item }) => (
  <View style={styles.itemCard}>
    <View style={styles.itemHeader}>
      <Text style={styles.code} numberOfLines={1}>{item.product?.code ?? '—'}</Text>
      <Badge label={item.status} variant={statusVariant(item.status)} />
    </View>
    <Text style={styles.name} numberOfLines={2}>{item.product?.name ?? 'Unknown product'}</Text>
    <View style={styles.metaRow}>
      <Meta icon="location-outline" value={locationLabel(item)} />
      <Meta icon="layers-outline" value={`${item.quantity} ${item.product?.unit ?? 'pcs'}`} />
    </View>
    {item.serialNumber ? <Meta icon="barcode-outline" value={item.serialNumber} /> : null}
  </View>
);

const Meta: React.FC<{ icon: keyof typeof Ionicons.glyphMap; value: string }> = ({ icon, value }) => (
  <View style={styles.meta}>
    <Ionicons name={icon} size={14} color={Colors.text.muted} />
    <Text style={styles.metaText} numberOfLines={1}>{value}</Text>
  </View>
);

/** Status drives the badge colour: green available, red dead, amber held. */
function statusVariant(status: StockStatus): 'success' | 'error' | 'warning' | 'default' {
  switch (status) {
    case 'AVAILABLE':
      return 'success';
    case 'DOA':
    case 'DAMAGED':
    case 'CANCELLED':
      return 'error';
    case 'QUARANTINE':
    case 'PENDING_INSPECTION':
    case 'PENDING_RECEIVING':
    case 'RTV_PENDING':
      return 'warning';
    default:
      return 'default';
  }
}

const Shell: React.FC<{
  search: string;
  setSearch: (v: string) => void;
  total?: number;
  searching?: boolean;
  children: React.ReactNode;
}> = ({ search, setSearch, total, searching, children }) => (
  <SafeAreaView style={styles.safe} edges={['top']}>
    <View style={styles.header}>
      <Text style={styles.title}>INVENTORY INQUIRY</Text>
      {total !== undefined ? <Text style={styles.count}>{total} rows</Text> : null}
    </View>
    <View style={styles.searchRow}>
      <Ionicons name="search-outline" size={20} color={Colors.text.muted} style={{ paddingRight: 10 }} />
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Search product code, name, serial…"
        placeholderTextColor={Colors.text.muted}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {searching ? <ActivityIndicator color={Colors.text.muted} size="small" /> : null}
      {search ? (
        <TouchableOpacity onPress={() => setSearch('')} hitSlop={10} style={{ paddingLeft: 8 }}>
          <Ionicons name="close-circle" size={20} color={Colors.text.muted} />
        </TouchableOpacity>
      ) : null}
    </View>
    {children}
  </SafeAreaView>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
  },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  count: { color: Colors.text.muted, fontSize: 12, fontWeight: '600' },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface,
    marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 14, height: 52,
    borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
  },
  search: { flex: 1, color: Colors.text.primary, fontSize: 15 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  listEmpty: { flexGrow: 1 },
  itemCard: {
    backgroundColor: Colors.card, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.border, gap: 8,
  },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  code: { color: Colors.cyan, fontSize: 14, fontWeight: '700', flex: 1 },
  name: { color: Colors.text.primary, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  metaRow: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  metaText: { color: Colors.text.secondary, fontSize: 12 },
});
