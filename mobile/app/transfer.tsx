import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { Meta, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { EmptyState, InlineError, LoadingState, NoAccessState } from '../src/components/ui/QueryStates';
import { useAuthStore } from '../src/store/auth.store';
import { useDebounced } from '../src/hooks/use-debounced';
import {
  useCreateRelocation,
  useMovableProducts,
  useMovableStock,
  useRelocationDestinations,
  useWarehouses,
} from '../src/hooks/use-pr3';
import type { DestinationSlot, MovableRow } from '../src/services/relocation.service';

/**
 * Relocate stock — the live path that replaces Stock Transfer.
 *
 * POST /transfer answers 410 Gone. Stock moves between slots through a
 * relocation request: this screen RAISES it. Nothing on the floor changes
 * until an approver accepts the request and the mover completes it, so the
 * screen says so rather than reporting a move.
 */
type Step = 'product' | 'row' | 'destination';

export default function RelocateScreen() {
  const router = useRouter();
  const can = useAuthStore((s) => s.can);
  const allowed = can('relocationRequest');

  const warehouses = useWarehouses();
  const [warehouseId, setWarehouseId] = useState<string | undefined>();
  const activeWarehouse = warehouseId ?? warehouses.data?.[0]?.warehouseId;

  const [step, setStep] = useState<Step>('product');
  const [search, setSearch] = useState('');
  const q = useDebounced(search, 350);
  const [productId, setProductId] = useState<string | undefined>();
  const [row, setRow] = useState<MovableRow | undefined>();
  const [slot, setSlot] = useState<DestinationSlot | undefined>();
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');

  const products = useMovableProducts(activeWarehouse, q);
  const rows = useMovableStock({ warehouseId: activeWarehouse, productId });
  const destinations = useRelocationDestinations({ warehouseId: activeWarehouse, stockItemId: row?.id });
  const create = useCreateRelocation();

  const cap = slot?.maxMovable ?? row?.quantity ?? 0;
  const qtyNum = Number(qty);
  const qtyValid = Number.isInteger(qtyNum) && qtyNum > 0 && qtyNum <= cap;
  const serialRow = !!row?.serialNumber;

  const openSlots = useMemo(
    () => (destinations.data?.slots ?? []).filter((s) => !s.unavailable),
    [destinations.data],
  );

  if (!allowed) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="RELOCATE STOCK" onBack={() => router.back()} />
        <NoAccessState what="raise a relocation request" />
      </SafeAreaView>
    );
  }

  const submit = () => {
    if (!activeWarehouse || !row || !slot) return;
    const quantity = serialRow ? row.quantity : qtyNum;
    Alert.alert(
      'Raise relocation request?',
      `${quantity} ${row.product?.unit ?? 'pcs'} of ${row.product?.code ?? 'stock'} from ` +
        `${row.slot?.code ?? 'its slot'} to ${slot.code ?? 'the chosen slot'}.\n\n` +
        'Nothing moves yet — an approver has to accept it first, then the move is confirmed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Raise request',
          onPress: () =>
            create.mutate(
              {
                warehouseId: activeWarehouse,
                reason: reason.trim() || undefined,
                lines: [{ stockItemId: row.id, toSlotId: slot.slotId, quantity }],
              },
              {
                onSuccess: (r) => {
                  Alert.alert(
                    'Request raised',
                    `${r.refNumber ?? 'The request'} is waiting for approval. The stock has not moved yet.`,
                    [{ text: 'OK', onPress: () => router.back() }],
                  );
                },
              },
            ),
        },
      ],
    );
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader
        title="RELOCATE STOCK"
        subtitle={
          step === 'product' ? 'Step 1 · choose the product' : step === 'row' ? 'Step 2 · choose the stock row' : 'Step 3 · choose the destination'
        }
        onBack={() => {
          if (step === 'destination') { setStep('row'); setSlot(undefined); setQty(''); }
          else if (step === 'row') { setStep('product'); setProductId(undefined); setRow(undefined); }
          else router.back();
        }}
      />

      {warehouses.data && warehouses.data.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {warehouses.data.map((w) => {
            const on = w.warehouseId === activeWarehouse;
            return (
              <TouchableOpacity
                key={w.warehouseId}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => {
                  setWarehouseId(w.warehouseId);
                  setStep('product'); setProductId(undefined); setRow(undefined); setSlot(undefined);
                }}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{w.code}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      <ScrollView contentContainerStyle={S.detail} keyboardShouldPersistTaps="handled">
        {step === 'product' ? (
          <>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color={Colors.text.muted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Product code or name"
                placeholderTextColor={Colors.text.muted}
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
              />
            </View>
            {products.error ? <InlineError error={products.error} onRetry={products.refetch} /> : null}
            {products.data === undefined ? (
              <LoadingState label="Loading movable stock" />
            ) : products.data.length === 0 ? (
              <EmptyState
                icon="cube-outline"
                title={q ? 'No match' : 'Nothing movable here'}
                hint={
                  q
                    ? 'No product with movable stock matches that.'
                    : 'Only stock that is on hand and not committed to a pick can be relocated.'
                }
              />
            ) : (
              products.data.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={S.card}
                  onPress={() => { setProductId(p.id); setStep('row'); }}
                >
                  <View style={S.row}>
                    <Text style={S.ref} numberOfLines={1}>{p.code}</Text>
                    <Text style={S.qty}>{p.quantity} {p.unit ?? ''}</Text>
                  </View>
                  <Text style={S.name} numberOfLines={2}>{p.name}</Text>
                  <View style={S.metaRow}>
                    <Meta icon="layers-outline" value={`${p.rows} row${p.rows === 1 ? '' : 's'}`} />
                    <Meta icon="location-outline" value={`${p.slots} slot${p.slots === 1 ? '' : 's'}`} />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </>
        ) : null}

        {step === 'row' ? (
          <>
            {rows.error ? <InlineError error={rows.error} onRetry={rows.refetch} /> : null}
            {rows.data === undefined ? (
              <LoadingState label="Loading stock rows" />
            ) : rows.data.length === 0 ? (
              <EmptyState icon="layers-outline" title="No movable row" hint="This product has no stock that can be moved right now." />
            ) : (
              rows.data.map((r) => {
                const blocked = !!r.openRelocation || !!r.countRef;
                return (
                  <TouchableOpacity
                    key={r.id}
                    style={[S.card, blocked && styles.blocked]}
                    disabled={blocked}
                    onPress={() => {
                      setRow(r);
                      setQty(r.serialNumber ? String(r.quantity) : String(r.quantity));
                      setStep('destination');
                    }}
                  >
                    <View style={S.row}>
                      <Text style={S.ref} numberOfLines={1}>
                        {r.slot?.rack?.code ? `${r.slot.rack.code} · ` : ''}{r.slot?.code ?? 'no slot'}
                      </Text>
                      <Text style={S.qty}>{r.quantity} {r.product?.unit ?? ''}</Text>
                    </View>
                    <View style={S.metaRow}>
                      <Badge label={r.status.replace(/_/g, ' ')} variant="default" />
                      {r.serialNumber ? <Meta icon="barcode-outline" value={r.serialNumber} /> : null}
                      {r.batchNumber ? <Meta icon="pricetags-outline" value={r.batchNumber} /> : null}
                    </View>
                    {blocked ? (
                      <Text style={styles.blockedText}>
                        {r.openRelocation
                          ? `Already on open relocation ${r.openRelocation}.`
                          : `Locked by cycle count ${r.countRef}.`}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })
            )}
          </>
        ) : null}

        {step === 'destination' && row ? (
          <>
            <View style={S.surface}>
              <Text style={S.sectionTitle}>MOVING</Text>
              <Text style={S.name}>{row.product?.code} · {row.product?.name}</Text>
              <Meta icon="location-outline" value={`from ${row.slot?.code ?? 'no slot'}`} />
            </View>

            {destinations.error ? <InlineError error={destinations.error} onRetry={destinations.refetch} /> : null}
            {destinations.data === undefined ? (
              <LoadingState label="Looking for room" />
            ) : openSlots.length === 0 ? (
              <EmptyState
                icon="alert-circle-outline"
                title="No slot can take it"
                hint={
                  destinations.data.hidden
                    ? `Every candidate was ruled out: ${Object.entries(destinations.data.hidden)
                        .map(([k, v]) => `${v} ${k}`)
                        .join(', ')}.`
                    : 'No slot in this warehouse has room for this row.'
                }
              />
            ) : (
              <>
                <Text style={S.sectionTitle}>DESTINATION</Text>
                {openSlots.map((s) => {
                  const on = s.slotId === slot?.slotId;
                  return (
                    <TouchableOpacity
                      key={s.slotId}
                      style={[S.card, on && styles.selected]}
                      onPress={() => {
                        setSlot(s);
                        const max = s.maxMovable ?? row.quantity;
                        setQty(String(Math.min(row.quantity, max)));
                      }}
                    >
                      <View style={S.row}>
                        <Text style={S.ref} numberOfLines={1}>
                          {s.rackCode ? `${s.rackCode} · ` : ''}{s.code}
                        </Text>
                        {on ? <Ionicons name="checkmark-circle" size={22} color={Colors.cyan} /> : null}
                      </View>
                      <View style={S.metaRow}>
                        <Meta
                          icon="cube-outline"
                          value={s.maxMovable == null ? 'no piece limit' : `takes up to ${s.maxMovable}`}
                        />
                        {s.atPlaceLimit ? <Meta icon="warning-outline" value="at place limit" /> : null}
                      </View>
                      {s.atPlaceLimit ? (
                        <Text style={S.note}>
                          The slot is at its row limit. The server allows it with a warning rather than refusing.
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}

                {slot ? (
                  <View style={S.surface}>
                    <Text style={S.sectionTitle}>QUANTITY</Text>
                    {serialRow ? (
                      <Text style={S.note}>
                        A serial-numbered row moves whole — {row.quantity} {row.product?.unit ?? 'pcs'}.
                      </Text>
                    ) : (
                      <>
                        <TextInput
                          style={styles.qtyInput}
                          value={qty}
                          onChangeText={setQty}
                          keyboardType="number-pad"
                          placeholder="0"
                          placeholderTextColor={Colors.text.muted}
                        />
                        <Text style={S.note}>
                          1 to {cap} {row.product?.unit ?? 'pcs'}
                          {cap < row.quantity ? ' — limited by the room left in that slot' : ''}.
                          {!serialRow && qtyNum > 0 && qtyNum < row.quantity
                            ? ' Part of the row moves; the rest stays where it is.'
                            : ''}
                        </Text>
                      </>
                    )}

                    <Text style={S.sectionTitle}>REASON (OPTIONAL)</Text>
                    <TextInput
                      style={styles.reasonInput}
                      value={reason}
                      onChangeText={setReason}
                      placeholder="Why the stock needs to move"
                      placeholderTextColor={Colors.text.muted}
                      multiline
                    />
                  </View>
                ) : null}

                {create.error ? <InlineError error={create.error} /> : null}

                <Button
                  label={create.isPending ? 'Raising request…' : 'Raise relocation request'}
                  onPress={submit}
                  size="lg"
                  loading={create.isPending}
                  disabled={!slot || (!serialRow && !qtyValid)}
                />
                <Text style={S.note}>
                  This raises a request only. The stock stays where it is until an approver accepts it and the
                  move is confirmed.
                </Text>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  chips: { paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18,
    borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card,
  },
  chipOn: { borderColor: Colors.cyan, backgroundColor: 'rgba(0,229,255,0.12)' },
  chipText: { color: Colors.text.secondary, fontSize: 12, fontWeight: '700' },
  chipTextOn: { color: Colors.cyan },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.card,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14, height: 50,
  },
  searchInput: { flex: 1, color: Colors.text.primary, fontSize: 15 },
  selected: { borderColor: Colors.cyan },
  blocked: { opacity: 0.55 },
  blockedText: { color: Colors.warning, fontSize: 12 },
  qtyInput: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 22, fontWeight: '800', textAlign: 'center', height: 56,
  },
  reasonInput: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 14, padding: 12, minHeight: 72, textAlignVertical: 'top',
  },
});
