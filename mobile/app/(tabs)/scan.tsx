import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { Colors } from '../../src/theme/colors';
import { OfflineBanner } from '../../src/components/ui/OfflineBanner';
import { Badge } from '../../src/components/ui/Badge';
import { ScanInput } from '../../src/components/scanner/ScanInput';
import { Meta, sharedStyles as S } from '../../src/components/ui/ScreenBits';
import { InlineError } from '../../src/components/ui/QueryStates';
import { useScannerStore } from '../../src/store/scanner.store';
import { scanFeedback } from '../../src/lib/scan-feedback';
import { scanService, type ValidateResult } from '../../src/services/scan.service';
import { locationLabel } from '../../src/types/entities';

/**
 * Look a barcode up.
 *
 * The SERVER decides what a code is (POST /scan/validate parses GS1, the
 * canonical TYPE|value codes, a request QR, or falls back to product code →
 * serial → batch). The device does not guess from prefixes: it used to route
 * on 'LOC-' / 'PICK-' / 'ASN-', which are not codes this WMS issues.
 *
 * Nothing here changes state — validate writes no ScanEvent. Scans that DO
 * change something happen inside the screen that owns the work (receiving,
 * put-away, picking), where the task context is known.
 */
export default function ScanScreen() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ raw: string; data: ValidateResult } | null>(null);
  const { history, record, settleLast, clearHistory } = useScannerStore();

  const lookup = useMutation({
    mutationFn: (raw: string) => scanService.validate(raw),
    retry: false,
    onSuccess: (data, raw) => {
      setResult({ raw, data });
      settleLast(data.found ? (data.entityType ?? 'found') : 'NOT_FOUND');
      void scanFeedback(data.found ? 'good' : 'bad');
    },
    onError: () => {
      settleLast('ERROR');
      void scanFeedback('bad');
    },
  });

  const onScan = (raw: string) => {
    record({ rawValue: raw, symbology: 'pending', result: null, at: Date.now() });
    lookup.mutate(raw);
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>SCAN</Text>
        {history.length ? (
          <TouchableOpacity onPress={clearHistory} hitSlop={12}>
            <Text style={styles.clear}>CLEAR</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={S.detail} keyboardShouldPersistTaps="handled">
      <OfflineBanner />
        <ScanInput
          label="BARCODE"
          value={code}
          onChangeText={setCode}
          onScan={onScan}
          hint="A handheld scanner types into this field and sends Enter — nothing to set up"
        />

        {lookup.isPending ? <Text style={S.note}>Looking it up…</Text> : null}
        {lookup.error ? <InlineError error={lookup.error} onRetry={() => lookup.mutate(result?.raw ?? code)} /> : null}

        {result ? <Resolved raw={result.raw} data={result.data} onOpen={(path, params) => router.push({ pathname: path as never, params: params as never })} /> : null}

        {history.length ? (
          <>
            <Text style={S.sectionTitle}>RECENT SCANS</Text>
            <FlatList
              scrollEnabled={false}
              data={history.slice(0, 20)}
              keyExtractor={(h, i) => `${h.at}-${i}`}
              contentContainerStyle={{ gap: 8 }}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.histRow} onPress={() => onScan(item.rawValue)}>
                  <Ionicons
                    name={item.result === null ? 'time-outline' : item.result === 'NOT_FOUND' || item.result === 'ERROR' ? 'close-circle-outline' : 'checkmark-circle-outline'}
                    size={18}
                    color={item.result === null ? Colors.text.muted : item.result === 'NOT_FOUND' || item.result === 'ERROR' ? Colors.error : Colors.success}
                  />
                  <Text style={styles.histCode} numberOfLines={1}>{item.rawValue}</Text>
                  <Text style={styles.histTime}>{new Date(item.at).toLocaleTimeString()}</Text>
                </TouchableOpacity>
              )}
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

/** What the server found, and the one thing worth doing with it. */
const Resolved: React.FC<{
  raw: string;
  data: ValidateResult;
  onOpen: (path: string, params?: Record<string, string>) => void;
}> = ({ raw, data, onOpen }) => {
  if (!data.found) {
    return (
      <View style={[S.surface, styles.bad]}>
        <View style={S.row}>
          <Text style={styles.resultCode} numberOfLines={2}>{raw}</Text>
          <Badge label="not found" variant="error" />
        </View>
        <Text style={S.note}>
          Read as {data.parsed.symbology.toLowerCase()} / {data.parsed.type}. Nothing in the system matches it —
          it may belong to another site, or the label may not be a WMS one.
        </Text>
      </View>
    );
  }

  const e = data.entity as Record<string, any>;
  return (
    <View style={[S.surface, styles.good]}>
      <View style={S.row}>
        <Text style={styles.resultCode} numberOfLines={1}>{raw}</Text>
        <Badge label={data.entityType ?? 'found'} variant="cyan" />
      </View>

      {data.entityType === 'stockItem' ? (
        <>
          <Text style={S.name}>{e.product?.code} · {e.product?.name}</Text>
          <View style={S.metaRow}>
            <Meta icon="cube-outline" value={`${e.quantity} on hand`} />
            <Meta icon="location-outline" value={locationLabel(e as never)} />
            <Meta icon="pricetag-outline" value={String(e.status ?? '').replace(/_/g, ' ')} />
          </View>
          {e.serialNumber ? <Meta icon="barcode-outline" value={e.serialNumber} /> : null}
          <Action label="Open in inventory" onPress={() => onOpen('/inventory', { barcode: raw })} />
        </>
      ) : data.entityType === 'product' ? (
        <>
          <Text style={S.name}>{e.code} · {e.name}</Text>
          <View style={S.metaRow}>
            {e.partNumber ? <Meta icon="pricetag-outline" value={e.partNumber} /> : null}
            {e.unit ? <Meta icon="cube-outline" value={e.unit} /> : null}
          </View>
          <Action label="Find this product's stock" onPress={() => onOpen('/inventory', { search: e.code })} />
        </>
      ) : data.entityType === 'request' ? (
        <>
          <Text style={S.name}>{e.refNumber}</Text>
          <View style={S.metaRow}>
            <Meta icon="list-outline" value={`${e.items?.length ?? 0} lines`} />
            <Meta icon="pricetag-outline" value={String(e.status ?? '').replace(/_/g, ' ')} />
          </View>
          <Action label="Open the approval queue" onPress={() => onOpen('/approval')} />
        </>
      ) : data.entityType === 'container' ? (
        <>
          <Text style={S.name}>{e.code}{e.name ? ` · ${e.name}` : ''}</Text>
          <View style={S.metaRow}>
            <Meta icon="cube-outline" value={`${e.stockItems?.length ?? 0} rows inside`} />
            <Meta icon="location-outline" value={[e.warehouse?.code, e.rack?.code, e.slot?.code].filter(Boolean).join(' / ') || 'Unassigned'} />
          </View>
        </>
      ) : data.entityType === 'location' ? (
        <>
          <Text style={S.name}>{e.warehouse?.code} / {e.rackCode ?? '—'} / {e.slotCode ?? '—'}</Text>
          <Text style={S.note}>A location code. Scan it inside put-away to store stock there.</Text>
        </>
      ) : (
        <Text style={S.note}>Resolved as {data.entityType}.</Text>
      )}
    </View>
  );
};

const Action: React.FC<{ label: string; onPress: () => void }> = ({ label, onPress }) => (
  <TouchableOpacity style={styles.action} onPress={onPress} activeOpacity={0.8}>
    <Text style={styles.actionLabel}>{label}</Text>
    <Ionicons name="arrow-forward" size={18} color={Colors.cyan} />
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
  },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  clear: { color: Colors.text.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  good: { borderColor: 'rgba(0,229,255,0.35)' },
  bad: { borderColor: 'rgba(239,68,68,0.35)' },
  resultCode: { color: Colors.cyan, fontSize: 15, fontWeight: '700', flex: 1 },
  action: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(0,229,255,0.1)', borderWidth: 1, borderColor: 'rgba(0,229,255,0.3)',
    borderRadius: 10, paddingHorizontal: 16, height: 56, marginTop: 4,
  },
  actionLabel: { color: Colors.cyan, fontSize: 15, fontWeight: '700' },
  histRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.card,
    borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14, height: 52,
  },
  histCode: { flex: 1, color: Colors.text.primary, fontSize: 14, fontWeight: '600' },
  histTime: { color: Colors.text.muted, fontSize: 11 },
});
