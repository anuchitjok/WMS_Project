import React from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { onlineManager } from '@tanstack/react-query';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { Meta, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { EmptyState, InlineError, LoadingState } from '../src/components/ui/QueryStates';
import { useOutboxActions, useOutboxList, useOutboxSync } from '../src/hooks/use-outbox';
import { describeScan } from '../src/services/scan.service';
import type { OutboxRow } from '../src/services/outbox';

/**
 * The queue of scans the server has not accepted.
 *
 * Everything here is work that HAS NOT HAPPENED in the WMS. A worker who
 * walked out of Wi-Fi range needs to see exactly that, and to see why anything
 * was refused — a refused scan is never retried on a timer, because a loop
 * would bury the reason.
 */
export default function OutboxScreen() {
  const router = useRouter();
  const list = useOutboxList();
  const sync = useOutboxSync();
  const { retry, discard, clearSettled } = useOutboxActions();

  const rows = list.data ?? [];
  const pending = rows.filter((r) => r.status === 'PENDING' || r.status === 'SENDING');
  const failed = rows.filter((r) => r.status === 'FAILED');
  const settled = rows.filter((r) => r.status === 'DONE' || r.status === 'DUPLICATE');

  if (list.data === undefined) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="SCAN QUEUE" onBack={() => router.back()} />
        {list.error ? <InlineError error={list.error} onRetry={list.refetch} /> : <LoadingState />}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader
        title="SCAN QUEUE"
        subtitle={
          pending.length
            ? `${pending.length} waiting to be sent`
            : failed.length
              ? `${failed.length} refused — needs a look`
              : 'Everything has been sent'
        }
        onBack={() => router.back()}
      />

      <FlatList
        data={[...pending, ...failed, ...settled]}
        keyExtractor={(r) => r.clientScanId}
        contentContainerStyle={rows.length ? S.list : S.listEmpty}
        ListEmptyComponent={
          <EmptyState
            icon="cloud-done-outline"
            title="Nothing waiting"
            hint="Scans made with no connection wait here until the device is back on the network."
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 10, marginBottom: 4 }}>
            {sync.error ? <InlineError error={sync.error} /> : null}
            {sync.data ? (
              <Text style={S.note}>
                Last send: {sync.data.accepted} accepted, {sync.data.refused} refused
                {sync.data.offline ? ' — the server could not be reached, so nothing was lost' : ''}.
              </Text>
            ) : null}
            {pending.length ? (
              <Button
                label={sync.isPending ? 'Sending…' : `Send ${pending.length} now`}
                onPress={() => sync.mutate()}
                loading={sync.isPending}
                disabled={!onlineManager.isOnline()}
                size="lg"
              />
            ) : null}
            {pending.length && !onlineManager.isOnline() ? (
              <Text style={S.note}>Still no connection. The queue goes up by itself as soon as there is one.</Text>
            ) : null}
          </View>
        }
        ListFooterComponent={
          settled.length ? (
            <TouchableOpacity onPress={() => clearSettled.mutate()} style={styles.footerBtn}>
              <Text style={styles.footerLabel}>Clear the {settled.length} already sent</Text>
            </TouchableOpacity>
          ) : null
        }
        renderItem={({ item }) => (
          <QueueRow
            row={item}
            onRetry={() => retry.mutate(item.clientScanId)}
            onDiscard={() =>
              Alert.alert(
                'Drop this scan?',
                `${item.label ?? item.workflow} · ${item.rawValue}\n\n` +
                  'It will never be sent. If the work was real, it will have to be scanned again.',
                [
                  { text: 'Keep it', style: 'cancel' },
                  { text: 'Drop it', style: 'destructive', onPress: () => discard.mutate(item.clientScanId) },
                ],
              )
            }
          />
        )}
      />
    </SafeAreaView>
  );
}

const QueueRow: React.FC<{ row: OutboxRow; onRetry: () => void; onDiscard: () => void }> = ({
  row, onRetry, onDiscard,
}) => {
  const waiting = row.status === 'PENDING' || row.status === 'SENDING';
  const refused = row.status === 'FAILED';
  const shown = refused ? describeScan(row.resultCode ?? undefined, row.message) : null;

  return (
    <View style={[S.card, refused && styles.refused, waiting && styles.waiting]}>
      <View style={S.row}>
        <Text style={S.ref} numberOfLines={1}>{row.workflow}</Text>
        <Badge
          label={
            row.status === 'DUPLICATE' ? 'already done' :
            row.status === 'DONE' ? 'sent' :
            row.status === 'FAILED' ? 'refused' : 'waiting'
          }
          variant={row.status === 'DONE' || row.status === 'DUPLICATE' ? 'success' : refused ? 'error' : 'info'}
        />
      </View>
      {row.label ? <Text style={S.name} numberOfLines={2}>{row.label}</Text> : null}
      <Text style={styles.code} numberOfLines={2}>{row.rawValue}</Text>
      <View style={S.metaRow}>
        <Meta icon="time-outline" value={new Date(row.createdAt).toLocaleString()} />
        {row.attempts > 0 ? <Meta icon="repeat-outline" value={`${row.attempts} attempt${row.attempts === 1 ? '' : 's'}`} /> : null}
      </View>

      {row.status === 'DUPLICATE' ? (
        <Text style={S.note}>
          The server already had this scan, so it was done exactly once — the first attempt did land.
        </Text>
      ) : null}
      {shown ? (
        <Text style={styles.reason}>
          {shown.title}{shown.detail ? ` — ${shown.detail}` : ''}
        </Text>
      ) : null}
      {waiting && row.message ? <Text style={S.note}>{row.message}</Text> : null}

      {refused ? (
        <View style={styles.actions}>
          <Button label="Try again" onPress={onRetry} variant="secondary" size="sm" style={{ flex: 1 }} />
          <Button label="Drop it" onPress={onDiscard} variant="ghost" size="sm" style={{ flex: 1 }} />
        </View>
      ) : null}
      {waiting ? (
        <TouchableOpacity onPress={onDiscard} hitSlop={8}>
          <Text style={styles.dropLink}>Drop this scan</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  refused: { borderColor: 'rgba(239,68,68,0.35)' },
  waiting: { borderColor: 'rgba(56,189,248,0.3)' },
  code: { color: Colors.text.primary, fontSize: 14, fontWeight: '600' },
  reason: { color: Colors.error, fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  dropLink: { color: Colors.text.muted, fontSize: 12, fontWeight: '600', paddingTop: 2 },
  footerBtn: { paddingVertical: 16, alignItems: 'center' },
  footerLabel: { color: Colors.text.muted, fontSize: 13, fontWeight: '600' },
});
