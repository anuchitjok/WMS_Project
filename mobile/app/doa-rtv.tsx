import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { ScanInput } from '../src/components/scanner/ScanInput';
import { Meta, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { EmptyState, InlineError, LoadingState, NoAccessState } from '../src/components/ui/QueryStates';
import { useAuthStore } from '../src/store/auth.store';
import { useStockByBarcode } from '../src/hooks/use-inventory';
import {
  useDeclareDoa,
  useDoaList,
  useDoaReasonCodes,
  useRaiseRtv,
  useRtvList,
  useVendors,
} from '../src/hooks/use-pr3';
import { locationLabel } from '../src/types/entities';

/**
 * DOA and RTV.
 *
 * Only AVAILABLE, QUARANTINE, DAMAGED, PENDING_INSPECTION and
 * RETURNED_UNUSED stock can be declared dead on arrival (DoaService
 * DECLARABLE), so the screen says so instead of letting the server refuse a
 * row the worker already scanned.
 *
 * The reason is NOT free text whenever the warehouse has DOA reason codes
 * configured: MasterDataService.resolveReason refuses anything but an active
 * code. The form asks the server which case it is in.
 */
const DECLARABLE = ['AVAILABLE', 'QUARANTINE', 'DAMAGED', 'PENDING_INSPECTION', 'RETURNED_UNUSED'];

type Tab = 'declare' | 'doa' | 'rtv';

export default function DoaRtvScreen() {
  const router = useRouter();
  const can = useAuthStore((s) => s.can);
  const allowed = can('doa');
  const [tab, setTab] = useState<Tab>('declare');

  if (!allowed) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="DOA / RTV" onBack={() => router.back()} />
        <NoAccessState what="declare stock DOA or raise a return to vendor" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title="DOA / RTV" onBack={() => router.back()} />
      <View style={styles.tabs}>
        {(
          [
            ['declare', 'Declare'],
            ['doa', 'DOA stock'],
            ['rtv', 'RTV cases'],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tab, tab === key && styles.tabOn]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextOn]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === 'declare' ? <DeclareTab /> : tab === 'doa' ? <DoaTab /> : <RtvTab />}
    </SafeAreaView>
  );
}

// ── Declare ─────────────────────────────────────────────────────────────────

function DeclareTab() {
  const [scan, setScan] = useState('');
  const [barcode, setBarcode] = useState<string | undefined>();
  const [reasonCode, setReasonCode] = useState<string | undefined>();
  const [reason, setReason] = useState('');

  const lookup = useStockByBarcode(barcode);
  const codes = useDoaReasonCodes();
  const declare = useDeclareDoa();

  const item = lookup.data;
  const codesRequired = (codes.data?.length ?? 0) > 0;
  const declarable = item ? DECLARABLE.includes(item.status) : false;
  const ready = !!item && declarable && (codesRequired ? !!reasonCode : reason.trim().length > 0);

  const submit = () => {
    if (!item) return;
    Alert.alert(
      'Declare this stock DOA?',
      `${item.product?.code ?? 'The item'} · ${item.quantity} pcs at ${locationLabel(item)} ` +
        'will be moved to DOA and taken out of available stock.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Declare DOA',
          style: 'destructive',
          onPress: () =>
            declare.mutate(
              {
                stockItemId: item.id,
                reasonCode: codesRequired ? reasonCode : undefined,
                reason: codesRequired ? undefined : reason.trim(),
              },
              {
                onSuccess: () => {
                  setScan(''); setBarcode(undefined); setReason(''); setReasonCode(undefined);
                  Alert.alert('Declared', 'The stock is now DOA. Raise an RTV case from the DOA tab if it goes back to the vendor.');
                },
              },
            ),
        },
      ],
    );
  };

  return (
    <ScrollView contentContainerStyle={S.detail} keyboardShouldPersistTaps="handled">
      <ScanInput
        label="STOCK BARCODE"
        value={scan}
        onChangeText={setScan}
        onScan={() => setBarcode(scan.trim() || undefined)}
      />
      <Button
        label="Look up"
        onPress={() => setBarcode(scan.trim() || undefined)}
        variant="secondary"
        disabled={!scan.trim()}
      />

      {lookup.error ? <InlineError error={lookup.error} onRetry={lookup.refetch} /> : null}
      {barcode && lookup.data === undefined && !lookup.error ? <LoadingState label="Looking the barcode up" /> : null}

      {item ? (
        <View style={S.surface}>
          <View style={S.row}>
            <Text style={S.ref} numberOfLines={1}>{item.product?.code ?? item.id}</Text>
            <Badge
              label={item.status.replace(/_/g, ' ')}
              variant={declarable ? 'default' : 'warning'}
            />
          </View>
          <Text style={S.name} numberOfLines={2}>{item.product?.name ?? '—'}</Text>
          <View style={S.metaRow}>
            <Meta icon="cube-outline" value={`${item.quantity} on hand`} />
            <Meta icon="location-outline" value={locationLabel(item)} />
            {item.serialNumber ? <Meta icon="barcode-outline" value={item.serialNumber} /> : null}
          </View>
          {!declarable ? (
            <Text style={styles.warn}>
              Stock in {item.status.replace(/_/g, ' ')} cannot be declared DOA — only{' '}
              {DECLARABLE.map((s) => s.replace(/_/g, ' ').toLowerCase()).join(', ')} can.
            </Text>
          ) : null}
        </View>
      ) : null}

      {item && declarable ? (
        <View style={S.surface}>
          <Text style={S.sectionTitle}>REASON</Text>
          {codes.data === undefined ? (
            <LoadingState label="Loading reasons" />
          ) : codesRequired ? (
            <>
              {codes.data.map((c) => {
                const on = c.code === reasonCode;
                return (
                  <TouchableOpacity
                    key={c.code}
                    style={[styles.option, on && styles.optionOn]}
                    onPress={() => setReasonCode(c.code)}
                  >
                    <Ionicons
                      name={on ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={on ? Colors.cyan : Colors.text.muted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionCode}>{c.code}</Text>
                      <Text style={S.note}>{c.description}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
              <Text style={S.note}>
                This warehouse records DOA against managed reason codes, so one has to be chosen.
              </Text>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                value={reason}
                onChangeText={setReason}
                placeholder="Why the item is dead on arrival"
                placeholderTextColor={Colors.text.muted}
                multiline
              />
              <Text style={S.note}>No DOA reason codes are configured, so a written reason is kept instead.</Text>
            </>
          )}

          {declare.error ? <InlineError error={declare.error} /> : null}
          <Button
            label={declare.isPending ? 'Declaring…' : 'Declare DOA'}
            onPress={submit}
            variant="danger"
            size="lg"
            loading={declare.isPending}
            disabled={!ready}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

// ── DOA stock ───────────────────────────────────────────────────────────────

function DoaTab() {
  const doa = useDoaList();
  const vendors = useVendors();
  const raise = useRaiseRtv();
  const [openFor, setOpenFor] = useState<string | undefined>();

  if (doa.data === undefined) {
    return doa.error ? <InlineError error={doa.error} onRetry={doa.refetch} /> : <LoadingState />;
  }

  return (
    <ScrollView contentContainerStyle={S.detail}>
      {doa.error ? <InlineError error={doa.error} onRetry={doa.refetch} /> : null}
      {doa.data.length === 0 ? (
        <EmptyState icon="checkmark-circle-outline" title="No DOA stock" hint="Nothing in your warehouses is flagged dead on arrival." />
      ) : (
        doa.data.map((item) => {
          const open = openFor === item.id;
          const pending = item.status === 'RTV_PENDING';
          return (
            <View key={item.id} style={S.card}>
              <View style={S.row}>
                <Text style={S.ref} numberOfLines={1}>{item.product?.code ?? item.id}</Text>
                <Badge label={item.status.replace(/_/g, ' ')} variant={pending ? 'warning' : 'error'} />
              </View>
              <Text style={S.name} numberOfLines={2}>{item.product?.name ?? '—'}</Text>
              <View style={S.metaRow}>
                <Meta icon="cube-outline" value={`${item.quantity} pcs`} />
                <Meta icon="location-outline" value={locationLabel(item)} />
              </View>
              {pending ? (
                <Text style={S.note}>An RTV case is already open for this row.</Text>
              ) : open ? (
                <>
                  <Text style={S.sectionTitle}>RETURN TO WHICH VENDOR?</Text>
                  {vendors.data === undefined ? (
                    <LoadingState label="Loading vendors" />
                  ) : (
                    vendors.data.map((v) => (
                      <TouchableOpacity
                        key={v.id}
                        style={styles.option}
                        onPress={() =>
                          raise.mutate(
                            { stockItemId: item.id, vendorId: v.id },
                            {
                              onSuccess: (c) => {
                                setOpenFor(undefined);
                                Alert.alert('RTV raised', `${c.refNumber ?? 'The case'} is open against ${v.name}.`);
                              },
                            },
                          )
                        }
                      >
                        <Ionicons name="business-outline" size={18} color={Colors.text.muted} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.optionCode}>{v.code}</Text>
                          <Text style={S.note}>{v.name}</Text>
                        </View>
                      </TouchableOpacity>
                    ))
                  )}
                  {raise.error ? <InlineError error={raise.error} /> : null}
                  <Button label="Cancel" onPress={() => setOpenFor(undefined)} variant="ghost" size="sm" />
                </>
              ) : (
                <Button
                  label="Raise RTV case"
                  onPress={() => setOpenFor(item.id)}
                  variant="secondary"
                  size="sm"
                  disabled={raise.isPending}
                />
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

// ── RTV cases ───────────────────────────────────────────────────────────────

function RtvTab() {
  const rtv = useRtvList();

  if (rtv.data === undefined) {
    return rtv.error ? <InlineError error={rtv.error} onRetry={rtv.refetch} /> : <LoadingState />;
  }

  return (
    <ScrollView contentContainerStyle={S.detail}>
      {rtv.error ? <InlineError error={rtv.error} onRetry={rtv.refetch} /> : null}
      {rtv.data.length === 0 ? (
        <EmptyState icon="return-down-back-outline" title="No RTV cases" hint="Nothing is on its way back to a vendor." />
      ) : (
        rtv.data.map((c) => (
          <View key={c.id} style={S.card}>
            <View style={S.row}>
              <Text style={S.ref} numberOfLines={1}>{c.refNumber}</Text>
              <Badge label={c.status.replace(/_/g, ' ')} variant={c.overdue ? 'error' : 'default'} />
            </View>
            <Text style={S.name} numberOfLines={2}>
              {c.stockItem?.product?.code ? `${c.stockItem.product.code} · ` : ''}
              {c.stockItem?.product?.name ?? c.description ?? '—'}
            </Text>
            <View style={S.metaRow}>
              {c.vendor?.name ? <Meta icon="business-outline" value={c.vendor.name} /> : null}
              {c.ageDays != null ? (
                <Meta
                  icon="time-outline"
                  value={`${c.ageDays}d old${c.slaDays != null ? ` / ${c.slaDays}d SLA` : ''}`}
                />
              ) : null}
            </View>
            {c.overdue ? <Text style={styles.warn}>Past its SLA.</Text> : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  tab: {
    flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10,
    borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card,
  },
  tabOn: { borderColor: Colors.cyan, backgroundColor: 'rgba(0,229,255,0.12)' },
  tabText: { color: Colors.text.secondary, fontSize: 13, fontWeight: '700' },
  tabTextOn: { color: Colors.cyan },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 12,
    borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.bg,
  },
  optionOn: { borderColor: Colors.cyan },
  optionCode: { color: Colors.text.primary, fontSize: 14, fontWeight: '700' },
  input: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 14, padding: 12, minHeight: 80, textAlignVertical: 'top',
  },
  warn: { color: Colors.warning, fontSize: 12, lineHeight: 18 },
});
