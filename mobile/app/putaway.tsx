import React, { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { ScanInput } from '../src/components/scanner/ScanInput';
import { useAuthStore } from '../src/store/auth.store';
import { useConfirmPutaway, usePutawayPending, useSlotSuggestions } from '../src/hooks/use-putaway';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import {
  EmptyState, ErrorState, InlineError, LoadingState, NoAccessState, describeError,
} from '../src/components/ui/QueryStates';
import { locationLabel, type StockItem } from '../src/types/entities';

/**
 * Put-away: take stock that has been received and give it a home.
 *
 * The suggestion list can legitimately come back empty — every slot full, or
 * blocked, or too small for the box. The screen shows that reason and still
 * lets the worker scan a slot by hand, which is what happens on the floor when
 * the system's picture of the racks is behind reality.
 */
export default function PutawayScreen() {
  const can = useAuthStore((s) => s.can);
  const [selected, setSelected] = useState<StockItem | null>(null);

  if (!can('putaway')) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="PUT AWAY" />
        <NoAccessState what="put-away" />
      </SafeAreaView>
    );
  }
  return selected ? (
    <PutawayDetail item={selected} onClose={() => setSelected(null)} />
  ) : (
    <PendingList onPick={setSelected} />
  );
}

const PendingList: React.FC<{ onPick: (i: StockItem) => void }> = ({ onPick }) => {
  const { data, error, fetchStatus, refetch } = usePutawayPending();
  const { refreshing, onRefresh } = useRefresh([qk.putaway.pending()]);

  if (data === undefined) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="PUT AWAY" />
        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : fetchStatus === 'paused' ? (
          <EmptyState icon="wifi-outline" title="No connection" hint="The queue will load once the device is back online." />
        ) : (
          <LoadingState label="Loading the put-away queue…" />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="PUT AWAY" subtitle={`${data.length} waiting`} />
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      <FlatList
        data={data}
        keyExtractor={(i) => i.id}
        contentContainerStyle={data.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={
          <EmptyState icon="checkmark-done-outline" title="Queue is clear" hint="Nothing is waiting to be put away." />
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => onPick(item)} activeOpacity={0.8}>
            <View style={styles.cardRow}>
              <Text style={styles.ref} numberOfLines={1}>{item.product?.code ?? item.productId}</Text>
              <Text style={styles.qty}>{item.quantity}</Text>
            </View>
            <Text style={styles.name} numberOfLines={2}>{item.product?.name ?? 'Unknown product'}</Text>
            <View style={styles.metaRow}>
              <Meta icon="location-outline" value={locationLabel(item)} />
              {item.serialNumber ? <Meta icon="barcode-outline" value={item.serialNumber} /> : null}
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
};

const PutawayDetail: React.FC<{ item: StockItem; onClose: () => void }> = ({ item, onClose }) => {
  const { data, error, refetch } = useSlotSuggestions(item.id, item.warehouseId);
  const confirm = useConfirmPutaway();
  const [manualSlot, setManualSlot] = useState('');

  const commit = (slotId: string, rackId: string | null, label: string) => {
    Alert.alert('Put away here?', `${item.product?.code ?? 'Stock'} × ${item.quantity} → ${label}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        onPress: () =>
          confirm.mutate(
            { stockItemId: item.id, location: { warehouseId: item.warehouseId, rackId, slotId } },
            {
              onSuccess: () => {
                Alert.alert('Put away', `${item.product?.code ?? 'Stock'} is now in ${label}.`);
                onClose();
              },
              onError: (e) => {
                const { title, detail } = describeError(e);
                Alert.alert(title, detail);
              },
            },
          ),
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title={item.product?.code ?? 'PUT AWAY'} onBack={onClose} />
      <ScrollView contentContainerStyle={styles.detail} keyboardShouldPersistTaps="handled">
        <View style={styles.summary}>
          <Text style={styles.name}>{item.product?.name ?? 'Unknown product'}</Text>
          <View style={styles.metaRow}>
            <Meta icon="layers-outline" value={`${item.quantity} ${item.product?.unit ?? 'pcs'}`} />
            <Meta icon="location-outline" value={locationLabel(item)} />
          </View>
          {item.serialNumber ? <Meta icon="barcode-outline" value={item.serialNumber} /> : null}
        </View>

        {confirm.error ? <InlineError error={confirm.error} /> : null}

        <Text style={styles.sectionTitle}>SUGGESTED SLOTS</Text>
        {data === undefined ? (
          error ? <ErrorState error={error} onRetry={refetch} /> : <LoadingState />
        ) : data.suggestions.length ? (
          data.suggestions.map((s) => {
            const label = [s.warehouseCode, s.rackCode, s.slotCode].filter(Boolean).join(' / ');
            return (
              <TouchableOpacity
                key={s.slotId}
                style={styles.slot}
                onPress={() => commit(s.slotId, s.rackId, label)}
                activeOpacity={0.8}
                disabled={confirm.isPending}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.slotCode}>{label}</Text>
                  <View style={styles.metaRow}>
                    {s.capacity != null ? <Meta icon="cube-outline" value={`${s.used ?? 0}/${s.capacity} used`} /> : null}
                    {s.zone ? <Meta icon="map-outline" value={s.zone} /> : null}
                  </View>
                  {s.holdsSameProduct ? <Badge label="same product here" variant="cyan" /> : null}
                </View>
                <Ionicons name="chevron-forward" size={22} color={Colors.text.muted} />
              </TouchableOpacity>
            );
          })
        ) : (
          /* Empty is an answer, not a failure — say which answer it is. */
          <View style={styles.reason}>
            <Ionicons name="information-circle-outline" size={20} color={Colors.warning} />
            <Text style={styles.reasonText}>
              {data.slotsConsidered === 0
                ? 'This warehouse has no active slots to suggest.'
                : `None of the ${data.slotsConsidered} slots checked can take this: ${[
                    data.skipped.full ? `${data.skipped.full} full` : null,
                    data.skipped.blocked ? `${data.skipped.blocked} blocked` : null,
                    data.skipped.tooSmall ? `${data.skipped.tooSmall} too small` : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}.`}
              {!data.hasProductSize ? ' This product has no dimensions recorded, so volume was not checked.' : ''}
            </Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>OR SCAN A SLOT</Text>
        <ScanInput
          value={manualSlot}
          onChangeText={setManualSlot}
          // Scanning the slot label IS the confirmation: a worker standing at
          // the rack should not have to reach for a button afterwards.
          onScan={(slot) => commit(slot, null, slot)}
          clearOnScan={false}
          label="SLOT ID"
          placeholder="Scan the slot label, or type it and press Enter"
          hint="Scanning a slot puts the item away there straight away"
        />
        <Button
          label="PUT AWAY HERE"
          size="lg"
          variant="secondary"
          disabled={!manualSlot.trim() || confirm.isPending}
          loading={confirm.isPending}
          onPress={() => commit(manualSlot.trim(), null, manualSlot.trim())}
        />
        <Text style={styles.note}>
          A scanned slot is checked by the server. If it is full, blocked or in another warehouse the move is
          refused and nothing changes.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const Header: React.FC<{ title: string; subtitle?: string; onBack?: () => void }> = ({ title, subtitle, onBack }) => (
  <View style={styles.header}>
    {onBack ? (
      <TouchableOpacity onPress={onBack} hitSlop={12} style={{ paddingRight: 12 }}>
        <Ionicons name="chevron-back" size={26} color={Colors.text.primary} />
      </TouchableOpacity>
    ) : null}
    <View style={{ flex: 1 }}>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
    </View>
  </View>
);

const Meta: React.FC<{ icon: keyof typeof Ionicons.glyphMap; value: string }> = ({ icon, value }) => (
  <View style={styles.meta}>
    <Ionicons name={icon} size={14} color={Colors.text.muted} />
    <Text style={styles.metaText} numberOfLines={1}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  sub: { color: Colors.text.secondary, fontSize: 13, marginTop: 2 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  listEmpty: { flexGrow: 1 },
  card: { backgroundColor: Colors.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 7 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ref: { color: Colors.cyan, fontSize: 14, fontWeight: '700', flex: 1 },
  qty: { color: Colors.text.primary, fontSize: 18, fontWeight: '800' },
  name: { color: Colors.text.primary, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  metaRow: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  metaText: { color: Colors.text.secondary, fontSize: 12 },
  detail: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
  summary: { backgroundColor: Colors.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 8 },
  sectionTitle: { color: Colors.text.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 6 },
  slot: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: Colors.card, borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: Colors.border, minHeight: 72,
  },
  slotCode: { color: Colors.cyan, fontSize: 16, fontWeight: '700' },
  reason: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    backgroundColor: 'rgba(245,158,11,0.1)', borderColor: 'rgba(245,158,11,0.3)',
    borderWidth: 1, borderRadius: 10, padding: 14,
  },
  reasonText: { color: Colors.text.secondary, fontSize: 13, lineHeight: 19, flex: 1 },
  note: { color: Colors.text.muted, fontSize: 12, lineHeight: 18 },
});
