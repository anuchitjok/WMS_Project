import React, { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ScrollView, Alert, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { FulfillmentCard, fulfillmentVariant } from '../src/components/warehouse/FulfillmentCard';
import { useAuthStore } from '../src/store/auth.store';
import {
  useAdvanceTask, useConfirmPick, useFulfillmentList, useFulfillmentTask, useReservationMode, useSetException,
} from '../src/hooks/use-fulfillment';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import {
  EmptyState, ErrorState, InlineError, LoadingState, NoAccessState, describeError,
} from '../src/components/ui/QueryStates';
import { PICK_EXCEPTIONS, type PickException } from '../src/types/api';
import { ScanInput } from '../src/components/scanner/ScanInput';
import { useWorkflowScan } from '../src/hooks/use-scan';
import { describeScan } from '../src/services/scan.service';
import type { FulfillmentItem } from '../src/types/entities';

/**
 * Picking.
 *
 * Every confirmed pick goes straight to the server, which owns double-pick
 * prevention and the inventory transaction. Nothing is marked picked in the UI
 * before the server says so — a line that looks picked but was refused would
 * send someone to a shelf twice.
 */
export default function PickingScreen() {
  const params = useLocalSearchParams<{ taskId?: string }>();
  const can = useAuthStore((s) => s.can);
  const [openId, setOpenId] = useState<string | null>(params.taskId ?? null);

  if (!can('fulfillment')) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="PICKING" />
        <NoAccessState what="picking" />
      </SafeAreaView>
    );
  }
  return openId ? <PickTask id={openId} onClose={() => setOpenId(null)} /> : <PickList onOpen={setOpenId} />;
}

const PickList: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const params = { status: 'PICKING' as const };
  const picking = useFulfillmentList(params);
  const allocated = useFulfillmentList({ status: 'ALLOCATED' });
  const { refreshing, onRefresh } = useRefresh([qk.fulfillment.list(params), qk.fulfillment.list({ status: 'ALLOCATED' })]);

  const rows = [...(picking.data ?? []), ...(allocated.data ?? [])];
  const loading = picking.data === undefined && allocated.data === undefined;
  const err = picking.error ?? allocated.error;

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="PICKING" />
        {err ? <ErrorState error={err} onRetry={picking.refetch} /> : <LoadingState label="Loading pick tasks…" />}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="PICKING" subtitle={`${rows.length} to pick`} />
      {err ? <InlineError error={err} onRetry={picking.refetch} /> : null}
      <FlatList
        data={rows}
        keyExtractor={(t) => t.id}
        contentContainerStyle={rows.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={<EmptyState icon="checkmark-done-outline" title="Nothing to pick" hint="No allocated or in-progress pick tasks." />}
        renderItem={({ item }) => <FulfillmentCard task={item} onPress={() => onOpen(item.id)} />}
      />
    </SafeAreaView>
  );
};

const PickTask: React.FC<{ id: string; onClose: () => void }> = ({ id, onClose }) => {
  const router = useRouter();
  const { data, error, refetch } = useFulfillmentTask(id);
  const mode = useReservationMode();
  const advance = useAdvanceTask(id);
  const exception = useSetException(id);

  if (data === undefined) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="PICK TASK" onBack={onClose} />
        {error ? <ErrorState error={error} onRetry={refetch} /> : <LoadingState />}
      </SafeAreaView>
    );
  }

  const lines = data.items ?? [];
  const outstanding = lines.filter((l) => l.qtyPicked < l.qtyRequested);
  const allPicked = lines.length > 0 && outstanding.length === 0;

  const flag = () => {
    Alert.alert('Report a problem', 'What is wrong with this task?', [
      { text: 'Cancel', style: 'cancel' },
      ...PICK_EXCEPTIONS.map((status: PickException) => ({
        text: status.replace(/_/g, ' '),
        onPress: () =>
          exception.mutate(
            { status },
            {
              onSuccess: () => Alert.alert('Reported', `${data.refNumber} is now ${status.replace(/_/g, ' ')}.`),
              onError: (e) => {
                const { title, detail } = describeError(e);
                Alert.alert(title, detail);
              },
            },
          ),
      })),
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title={data.refNumber} onBack={onClose} />
      <ScrollView contentContainerStyle={styles.detail} keyboardShouldPersistTaps="handled">
        <View style={styles.summary}>
          <View style={styles.cardRow}>
            <Badge label={data.status.replace(/_/g, ' ')} variant={fulfillmentVariant(data.status)} />
            <Text style={styles.sub}>{lines.length - outstanding.length}/{lines.length} lines</Text>
          </View>
          {data.requestRef ? <Meta icon="document-text-outline" value={`Request ${data.requestRef}`} /> : null}
          {mode.data ? <Text style={styles.note}>{mode.data.summary}</Text> : null}
        </View>

        {exception.error ? <InlineError error={exception.error} /> : null}
        {advance.error ? <InlineError error={advance.error} /> : null}

        <Text style={styles.sectionTitle}>SCAN TO PICK</Text>
        <ScanPick taskId={id} />

        <Text style={styles.sectionTitle}>LINES</Text>
        {lines.map((line) => (
          <PickLine key={line.id} taskId={id} line={line} />
        ))}

        {allPicked ? (
          <Button
            label="PICKING DONE — SEND ON"
            size="lg"
            loading={advance.isPending}
            onPress={() =>
              advance.mutate(
                {},
                {
                  onSuccess: (t) => {
                    Alert.alert('Task advanced', `${data.refNumber} is now ${t.status.replace(/_/g, ' ')}.`);
                    router.push({ pathname: '/packing', params: { taskId: id } });
                  },
                  onError: (e) => {
                    const { title, detail } = describeError(e);
                    Alert.alert(title, detail);
                  },
                },
              )
            }
          />
        ) : (
          <Text style={styles.note}>
            {outstanding.length} {outstanding.length === 1 ? 'line is' : 'lines are'} still short. Confirm each one, or
            report a problem if the stock is not there.
          </Text>
        )}

        <Button label="REPORT A PROBLEM" variant="ghost" size="md" onPress={flag} loading={exception.isPending} />
      </ScrollView>
    </SafeAreaView>
  );
};

/**
 * Scanning a unit confirms the line that holds it.
 *
 * POST /scan workflow PICK finds the task line reserved for the scanned unit
 * and confirms it in full through the same PickingService the board uses, so a
 * scan and a tap cannot disagree. The server answers 200 with a result code
 * even when it refuses — DUPLICATE for a unit already picked, ERROR when the
 * unit is not reserved for this request — so the code is what is reported, not
 * the absence of an exception.
 */
const ScanPick: React.FC<{ taskId: string }> = ({ taskId }) => {
  const [code, setCode] = useState('');
  const scan = useWorkflowScan('PICK');
  const outcome = scan.data;
  const shown = outcome ? describeScan(outcome.result ?? outcome.event?.result, outcome.message ?? outcome.event?.message) : null;

  return (
    <View style={{ gap: 4 }}>
      <ScanInput
        value={code}
        onChangeText={setCode}
        onScan={(raw) => scan.mutate({ rawValue: raw, context: { taskId } })}
        label="UNIT LABEL OR SERIAL"
        placeholder="Scan the unit, or type it and press Enter"
        hint="Scanning a unit confirms its whole line — the product code alone will not do"
      />
      {scan.isPending ? <Text style={styles.note}>Sending the scan…</Text> : null}
      {scan.error ? <InlineError error={scan.error} /> : null}
      {shown && !scan.isPending ? (
        <View
          style={[
            styles.scanResult,
            shown.tone === 'good' && styles.scanGood,
            shown.tone === 'warn' && styles.scanWarn,
            shown.tone === 'bad' && styles.scanBad,
          ]}
        >
          <Ionicons
            name={shown.tone === 'good' ? 'checkmark-circle' : shown.tone === 'warn' ? 'alert-circle' : 'close-circle'}
            size={22}
            color={shown.tone === 'good' ? Colors.success : shown.tone === 'warn' ? Colors.warning : Colors.error}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.scanTitle}>{shown.title}</Text>
            {shown.detail ? <Text style={styles.note}>{shown.detail}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
};

/** One pick line: the quantity is editable because short picks are normal. */
const PickLine: React.FC<{ taskId: string; line: FulfillmentItem }> = ({ taskId, line }) => {
  const confirmPick = useConfirmPick(taskId);
  const remaining = line.qtyRequested - line.qtyPicked;
  const [qty, setQty] = useState(String(Math.max(0, remaining)));
  const done = remaining <= 0;

  const n = Number(qty);
  const valid = Number.isFinite(n) && n > 0 && n <= remaining;

  return (
    <View style={[styles.line, done && styles.lineDone]}>
      <View style={styles.cardRow}>
        <Text style={styles.ref} numberOfLines={1}>{line.product?.code ?? line.productId}</Text>
        {done ? (
          <Badge label="picked" variant="success" />
        ) : (
          <Text style={styles.qty}>{line.qtyPicked}/{line.qtyRequested}</Text>
        )}
      </View>
      <Text style={styles.name} numberOfLines={2}>{line.product?.name ?? ''}</Text>
      {line.binLocation ? <Meta icon="location-outline" value={line.binLocation} /> : null}
      {line.isShortPick ? <Badge label="short pick" variant="warning" /> : null}

      {!done ? (
        <>
          {confirmPick.error ? <InlineError error={confirmPick.error} /> : null}
          <View style={styles.pickRow}>
            <TextInput
              style={styles.qtyInput}
              value={qty}
              onChangeText={setQty}
              keyboardType="number-pad"
              maxLength={6}
              selectTextOnFocus
            />
            <Button
              label={`PICK ${valid ? n : ''}`.trim()}
              size="md"
              style={{ flex: 1 }}
              disabled={!valid || confirmPick.isPending}
              loading={confirmPick.isPending}
              onPress={() =>
                confirmPick.mutate(
                  { itemId: line.id, qty: n },
                  {
                    onError: (e) => {
                      const { title, detail } = describeError(e);
                      Alert.alert(title, detail);
                    },
                  },
                )
              }
            />
          </View>
          <Text style={styles.note}>{remaining} still to pick on this line.</Text>
        </>
      ) : null}
    </View>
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
  scanResult: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 10,
    borderWidth: 1, padding: 12, marginBottom: 6,
  },
  scanGood: { borderColor: 'rgba(34,197,94,0.35)', backgroundColor: 'rgba(34,197,94,0.08)' },
  scanWarn: { borderColor: 'rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.08)' },
  scanBad: { borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.08)' },
  scanTitle: { color: Colors.text.primary, fontSize: 14, fontWeight: '700' },
  safe: { flex: 1, backgroundColor: Colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  sub: { color: Colors.text.secondary, fontSize: 13 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  listEmpty: { flexGrow: 1 },
  detail: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
  summary: { backgroundColor: Colors.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 8 },
  sectionTitle: { color: Colors.text.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 6 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ref: { color: Colors.cyan, fontSize: 14, fontWeight: '700', flex: 1 },
  qty: { color: Colors.text.primary, fontSize: 16, fontWeight: '800' },
  name: { color: Colors.text.primary, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  metaText: { color: Colors.text.secondary, fontSize: 12 },
  line: { backgroundColor: Colors.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 8 },
  lineDone: { opacity: 0.6 },
  pickRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 2 },
  qtyInput: {
    width: 88, height: 52, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.surface, color: Colors.text.primary,
    fontSize: 20, fontWeight: '800', textAlign: 'center',
  },
  note: { color: Colors.text.muted, fontSize: 12, lineHeight: 18 },
});
