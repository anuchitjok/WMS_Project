import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ScrollView, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { useAuthStore } from '../src/store/auth.store';
import { useInspectReceiving, useReceiving, useReceivingList, useVerifyReceiving } from '../src/hooks/use-receiving';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import {
  EmptyState, ErrorState, InlineError, LoadingState, NoAccessState, describeError,
} from '../src/components/ui/QueryStates';
import { INSPECTION_OUTCOMES, type InspectItem, type InspectionOutcome } from '../src/services/receiving.service';
import type { Receiving } from '../src/types/entities';
import { ScanInput } from '../src/components/scanner/ScanInput';
import { useWorkflowScan } from '../src/hooks/use-scan';
import { describeScan } from '../src/services/scan.service';

/**
 * Goods receiving.
 *
 * Inspect and Verify are alternatives, not steps: both complete the receipt, so
 * the backend answers 409 for whichever comes second. Verify accepts the lines
 * as delivered; Inspect records a per-line outcome. The screen therefore offers
 * one or the other, and says so.
 */
export default function ReceivingScreen() {
  const can = useAuthStore((s) => s.can);
  const [openId, setOpenId] = useState<string | null>(null);

  if (!can('receiving')) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="GOODS RECEIVING" />
        <NoAccessState what="goods receiving" />
      </SafeAreaView>
    );
  }
  return openId ? (
    <ReceiptDetail id={openId} onClose={() => setOpenId(null)} />
  ) : (
    <ReceiptList onOpen={setOpenId} />
  );
}

// ── List ────────────────────────────────────────────────────────────────────

const ReceiptList: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const { data, error, fetchStatus, refetch } = useReceivingList();
  const { refreshing, onRefresh } = useRefresh([qk.receiving.list(undefined)]);

  // Awaiting-action receipts first: that is what a receiver came here to do.
  const sorted = useMemo(() => {
    if (!data) return [];
    const open = (r: Receiving) => r.status !== 'completed' && r.status !== 'cancelled';
    return [...data].sort((a, b) => Number(open(b)) - Number(open(a)));
  }, [data]);

  if (data === undefined) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="GOODS RECEIVING" />
        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : fetchStatus === 'paused' ? (
          <EmptyState icon="wifi-outline" title="No connection" hint="Receipts will load once the device is back online." />
        ) : (
          <LoadingState label="Loading receipts…" />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title="GOODS RECEIVING" subtitle={`${sorted.length} receipts`} />
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      <FlatList
        data={sorted}
        keyExtractor={(r) => r.id}
        contentContainerStyle={sorted.length ? styles.list : styles.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={<EmptyState icon="download-outline" title="No receipts" hint="Nothing has been booked in for your warehouses." />}
        renderItem={({ item }) => {
          const done = item.status === 'completed' || item.status === 'cancelled';
          return (
            <TouchableOpacity style={styles.card} onPress={() => onOpen(item.id)} activeOpacity={0.8}>
              <View style={styles.cardRow}>
                <Text style={styles.ref} numberOfLines={1}>{item.refNumber}</Text>
                <Badge
                  label={item.status.replace(/_/g, ' ')}
                  variant={done ? 'success' : 'warning'}
                />
              </View>
              {item.sourceRef ? <Text style={styles.sub} numberOfLines={1}>{item.sourceRef}</Text> : null}
              <View style={styles.metaRow}>
                <Meta icon="list-outline" value={`${item.items?.length ?? 0} lines`} />
                {item.poNumber ? <Meta icon="document-text-outline" value={item.poNumber} /> : null}
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
};

// ── Detail ──────────────────────────────────────────────────────────────────

const ReceiptDetail: React.FC<{ id: string; onClose: () => void }> = ({ id, onClose }) => {
  const router = useRouter();
  const { data, error, refetch } = useReceiving(id);
  const inspect = useInspectReceiving(id);
  const verify = useVerifyReceiving(id);

  /** Per-line inspection outcome, kept as a draft until it is sent. */
  const [outcomes, setOutcomes] = useState<Record<string, InspectionOutcome>>({});
  const [mode, setMode] = useState<'none' | 'inspect'>('none');

  const busy = inspect.isPending || verify.isPending;
  const closed = data?.status === 'completed' || data?.status === 'cancelled';

  if (data === undefined) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader title="RECEIPT" onBack={onClose} />
        {error ? <ErrorState error={error} onRetry={refetch} /> : <LoadingState />}
      </SafeAreaView>
    );
  }

  const lines = data.items ?? [];

  const submitInspection = () => {
    const items: InspectItem[] = lines.map((l) => ({
      itemId: l.id,
      inspectedQty: l.quantity,
      inspectionOutcome: outcomes[l.id] ?? 'good',
    }));
    inspect.mutate(items, {
      onSuccess: () => {
        Alert.alert('Inspection recorded', `${items.length} ${items.length === 1 ? 'line' : 'lines'} inspected on ${data.refNumber}.`);
        setMode('none');
      },
      // The draft stays on screen on failure so nothing has to be re-entered.
      onError: (e) => {
        const { title, detail } = describeError(e);
        Alert.alert(title, detail);
      },
    });
  };

  const submitVerify = () => {
    Alert.alert(
      'Accept as delivered?',
      `${data.refNumber} will be completed and its ${lines.length} ${lines.length === 1 ? 'line' : 'lines'} booked into stock. This cannot be done twice.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Accept',
          onPress: () =>
            verify.mutate(undefined, {
              onSuccess: () => Alert.alert('Receipt verified', `${data.refNumber} is now complete.`),
              onError: (e) => {
                const { title, detail } = describeError(e);
                Alert.alert(title, detail);
              },
            }),
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader title={data.refNumber} onBack={onClose} />
      <ScrollView contentContainerStyle={styles.detail}>
        <View style={styles.summary}>
          <Badge label={data.status.replace(/_/g, ' ')} variant={closed ? 'success' : 'warning'} />
          {data.sourceRef ? <Text style={styles.sub}>{data.sourceRef}</Text> : null}
          {data.poNumber ? <Meta icon="document-text-outline" value={`PO ${data.poNumber}`} /> : null}
          {data.awbNumber ? <Meta icon="airplane-outline" value={`AWB ${data.awbNumber}`} /> : null}
        </View>

        {(inspect.error || verify.error) && (
          <InlineError error={inspect.error ?? verify.error} />
        )}

        {!closed ? (
          <>
            <Text style={styles.sectionTitle}>CHECK A UNIT AGAINST THIS RECEIPT</Text>
            <ScanVerify grId={id} />
          </>
        ) : null}

        <Text style={styles.sectionTitle}>LINES ({lines.length})</Text>
        {lines.map((l) => (
          <View key={l.id} style={styles.line}>
            <View style={styles.cardRow}>
              <Text style={styles.ref} numberOfLines={1}>{l.product?.code ?? l.productId}</Text>
              <Text style={styles.qty}>{l.quantity}</Text>
            </View>
            <Text style={styles.name} numberOfLines={2}>{l.product?.name ?? ''}</Text>
            {l.serialNumber ? <Meta icon="barcode-outline" value={l.serialNumber} /> : null}
            {l.inspectionOutcome ? (
              <Badge label={`inspected: ${l.inspectionOutcome}`} variant={l.inspectionOutcome === 'good' ? 'success' : 'warning'} />
            ) : mode === 'inspect' ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.outcomeRow}>
                {INSPECTION_OUTCOMES.map((o) => {
                  const on = (outcomes[l.id] ?? 'good') === o;
                  return (
                    <TouchableOpacity
                      key={o}
                      onPress={() => setOutcomes((prev) => ({ ...prev, [l.id]: o }))}
                      style={[styles.outcome, on && styles.outcomeOn]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.outcomeLabel, on && styles.outcomeLabelOn]}>{o.replace(/_/g, ' ')}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        ))}

        {closed ? (
          <Text style={styles.note}>
            This receipt is {data.status}. Nothing further can be recorded against it.
          </Text>
        ) : (
          <View style={styles.actions}>
            <Text style={styles.note}>
              Choose one: accept the delivery as it stands, or record a per-line inspection. Either one completes
              the receipt, so the other is no longer possible afterwards.
            </Text>
            {mode === 'inspect' ? (
              <>
                <Button label="SUBMIT INSPECTION" onPress={submitInspection} loading={inspect.isPending} size="lg" />
                <TouchableOpacity onPress={() => setMode('none')} disabled={busy} style={styles.linkBtn}>
                  <Text style={styles.link}>Cancel inspection</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Button label="ACCEPT AS DELIVERED" onPress={submitVerify} loading={verify.isPending} size="lg" />
                <TouchableOpacity onPress={() => setMode('inspect')} disabled={busy} style={styles.linkBtn}>
                  <Text style={styles.link}>Record an inspection instead</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}
        <TouchableOpacity onPress={() => router.push('/doa-rtv')} style={styles.linkBtn}>
          <Text style={styles.link}>Something is damaged or dead on arrival →</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

// ── Bits ────────────────────────────────────────────────────────────────────

/**
 * Check a scanned unit against this receipt before inspecting it.
 *
 * POST /scan workflow RECEIVE looks the serial up among this receipt's lines
 * and answers SUCCESS or "Item not found in this receiving record". It changes
 * nothing — it tells the person at the dock whether the box in their hand
 * belongs to the paperwork in front of them, which is the question a scanner
 * is for here. Completing the receipt is still inspect or verify below.
 */
const ScanVerify: React.FC<{ grId: string }> = ({ grId }) => {
  const [code, setCode] = useState('');
  const scan = useWorkflowScan('RECEIVE');
  const outcome = scan.data;
  const shown = outcome
    ? describeScan(outcome.result ?? outcome.event?.result, outcome.message ?? outcome.event?.message)
    : null;

  return (
    <View style={{ gap: 4 }}>
      <ScanInput
        value={code}
        onChangeText={setCode}
        onScan={(raw) => scan.mutate({ rawValue: raw, context: { grId } })}
        label="UNIT SERIAL"
        placeholder="Scan the unit, or type it and press Enter"
        hint="Checks the unit against this receipt only — nothing is received yet"
      />
      {scan.isPending ? <Text style={styles.note}>Checking…</Text> : null}
      {scan.error ? <InlineError error={scan.error} /> : null}
      {shown && !scan.isPending ? (
        <View style={[styles.scanResult, shown.tone === 'good' ? styles.scanGood : shown.tone === 'warn' ? styles.scanWarn : styles.scanBad]}>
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

const ScreenHeader: React.FC<{ title: string; subtitle?: string; onBack?: () => void }> = ({ title, subtitle, onBack }) => (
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
  qty: { color: Colors.text.primary, fontSize: 16, fontWeight: '800' },
  name: { color: Colors.text.primary, fontSize: 14, lineHeight: 19 },
  metaRow: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  metaText: { color: Colors.text.secondary, fontSize: 12 },
  detail: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
  summary: { backgroundColor: Colors.surface, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 8, alignItems: 'flex-start' },
  sectionTitle: { color: Colors.text.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 6 },
  scanResult: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 10,
    borderWidth: 1, padding: 12, marginBottom: 6,
  },
  scanGood: { borderColor: 'rgba(34,197,94,0.35)', backgroundColor: 'rgba(34,197,94,0.08)' },
  scanWarn: { borderColor: 'rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.08)' },
  scanBad: { borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.08)' },
  scanTitle: { color: Colors.text.primary, fontSize: 14, fontWeight: '700' },
  line: { backgroundColor: Colors.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.border, gap: 7 },
  outcomeRow: { gap: 8, paddingTop: 4 },
  outcome: { paddingHorizontal: 12, height: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  outcomeOn: { backgroundColor: 'rgba(0,229,255,0.12)', borderColor: 'rgba(0,229,255,0.4)' },
  outcomeLabel: { color: Colors.text.secondary, fontSize: 12, fontWeight: '600' },
  outcomeLabelOn: { color: Colors.cyan },
  actions: { gap: 10, marginTop: 10 },
  note: { color: Colors.text.secondary, fontSize: 12, lineHeight: 18 },
  linkBtn: { paddingVertical: 10, alignItems: 'center' },
  link: { color: Colors.cyan, fontSize: 13, fontWeight: '600' },
});
