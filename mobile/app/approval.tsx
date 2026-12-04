import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ScrollView, Alert, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { Meta, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { useAuthStore } from '../src/store/auth.store';
import { useDecideRequest, usePendingRequests, useRequest } from '../src/hooks/use-pr3';
import type { WithdrawalRequest } from '../src/services/requests.service';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import { EmptyState, ErrorState, InlineError, LoadingState, NoAccessState, describeError } from '../src/components/ui/QueryStates';

/**
 * Approval queue.
 *
 * This is the withdrawal-request decision (PATCH /requests/:id/approve), not
 * the /approvals governance instances: it is the call that actually moves a
 * request forward, and approving it reserves stock, so the decision is
 * confirmed before it is sent.
 */
export default function ApprovalScreen() {
  const can = useAuthStore((s) => s.can);
  const [open, setOpen] = useState<WithdrawalRequest | null>(null);

  if (!can('approvalDecide')) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="APPROVAL QUEUE" />
        <NoAccessState what="approving requests" />
      </SafeAreaView>
    );
  }
  return open ? <Decide row={open} onClose={() => setOpen(null)} /> : <Queue onOpen={setOpen} />;
}

const Queue: React.FC<{ onOpen: (row: WithdrawalRequest) => void }> = ({ onOpen }) => {
  const { data, error, fetchStatus, refetch } = usePendingRequests();
  const { refreshing, onRefresh } = useRefresh([qk.approval.pending()]);

  if (data === undefined) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="APPROVAL QUEUE" />
        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : fetchStatus === 'paused' ? (
          <EmptyState icon="wifi-outline" title="No connection" hint="The queue will load once the device is online." />
        ) : (
          <LoadingState label="Loading requests awaiting a decision…" />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title="APPROVAL QUEUE" subtitle={`${data.length} awaiting a decision`} />
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      <FlatList
        data={data}
        keyExtractor={(r) => r.id}
        contentContainerStyle={data.length ? S.list : S.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={<EmptyState icon="checkmark-done-outline" title="Nothing to approve" hint="No submitted requests are waiting on you." />}
        renderItem={({ item }) => (
          <TouchableOpacity style={S.card} onPress={() => onOpen(item)} activeOpacity={0.8}>
            <View style={S.row}>
              <Text style={S.ref} numberOfLines={1}>{item.refNumber}</Text>
              {item.priority ? <Badge label={item.priority} variant={item.priority === 'URGENT' ? 'error' : 'info'} /> : null}
            </View>
            {item.purpose ? <Text style={S.name} numberOfLines={2}>{item.purpose}</Text> : null}
            <View style={S.metaRow}>
              {item.requester?.fullName ? <Meta icon="person-outline" value={item.requester.fullName} /> : null}
              {item.department ? <Meta icon="business-outline" value={item.department} /> : null}
              <Meta icon="list-outline" value={`${item.items?.length ?? 0} lines`} />
            </View>
            {/* The backend already worked out whether stock covers it. */}
            {item.stockOk === false ? <Badge label="stock short" variant="warning" /> : null}
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
};

/**
 * `row` is the list row the approver tapped. The detail endpoint does not
 * return stockOk / stockShortages — only the list computes them — so the
 * shortage warning is carried in from the row rather than silently dropped.
 */
const Decide: React.FC<{ row: WithdrawalRequest; onClose: () => void }> = ({ row, onClose }) => {
  const id = row.id;
  const { data, error, refetch } = useRequest(id);
  const decide = useDecideRequest(id);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  if (data === undefined) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="REQUEST" onBack={onClose} />
        {error ? <ErrorState error={error} onRetry={refetch} /> : <LoadingState />}
      </SafeAreaView>
    );
  }

  const send = (approved: boolean) => {
    decide.mutate(
      { approved, rejectReason: approved ? undefined : reason.trim() || undefined },
      {
        onSuccess: () => {
          Alert.alert(approved ? 'Approved' : 'Rejected', `${data.refNumber} has been ${approved ? 'approved' : 'rejected'}.`);
          onClose();
        },
        // The typed reason stays put on failure so it need not be re-entered.
        onError: (e) => {
          const { title, detail } = describeError(e);
          Alert.alert(title, detail);
        },
      },
    );
  };

  const confirmApprove = () =>
    Alert.alert(
      'Approve this request?',
      `${data.refNumber} will be approved and stock reserved for its ${data.items?.length ?? 0} lines.`,
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Approve', onPress: () => send(true) }],
    );

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title={data.refNumber} onBack={onClose} />
      <ScrollView contentContainerStyle={S.detail} keyboardShouldPersistTaps="handled">
        <View style={S.surface}>
          <View style={S.row}>
            <Badge label={(data.stage ?? data.status).replace(/_/g, ' ')} variant="warning" />
            {data.priority ? <Badge label={data.priority} variant={data.priority === 'URGENT' ? 'error' : 'info'} /> : null}
          </View>
          {data.purpose ? <Text style={S.name}>{data.purpose}</Text> : null}
          {data.requester?.fullName ? <Meta icon="person-outline" value={data.requester.fullName} /> : null}
          {data.department ? <Meta icon="business-outline" value={data.department} /> : null}
          {data.requiredDate ? <Meta icon="calendar-outline" value={new Date(data.requiredDate).toLocaleDateString()} /> : null}
          {row.stockOk === false ? (
            <>
              <Text style={styles.warn}>
                Stock does not cover this request in full, so approving it may be refused outright.
              </Text>
              {(row.stockShortages ?? []).map((s) => (
                <Text key={s.productName} style={styles.warn}>
                  · {s.productName}: {s.requested} wanted, {s.available} available
                </Text>
              ))}
            </>
          ) : null}
        </View>

        {decide.error ? <InlineError error={decide.error} /> : null}

        <Text style={S.sectionTitle}>LINES ({data.items?.length ?? 0})</Text>
        {(data.items ?? []).map((l) => (
          <View key={l.id} style={S.card}>
            <View style={S.row}>
              <Text style={S.ref} numberOfLines={1}>{l.product?.code ?? l.productId}</Text>
              <Text style={S.qty}>{l.quantityRequested}</Text>
            </View>
            <Text style={S.name} numberOfLines={2}>{l.product?.name ?? ''}</Text>
          </View>
        ))}

        {rejecting ? (
          <>
            <Text style={S.sectionTitle}>WHY IS IT REJECTED?</Text>
            <TextInput
              style={styles.reason}
              value={reason}
              onChangeText={setReason}
              placeholder="The requester will see this."
              placeholderTextColor={Colors.text.muted}
              multiline
              maxLength={500}
            />
            <Button label="CONFIRM REJECTION" variant="danger" size="lg" loading={decide.isPending} onPress={() => send(false)} />
            <TouchableOpacity onPress={() => setRejecting(false)} style={styles.linkBtn}>
              <Text style={styles.link}>Back</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Button label="APPROVE" size="lg" loading={decide.isPending} onPress={confirmApprove} />
            <Button label="REJECT" variant="ghost" size="md" onPress={() => setRejecting(true)} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  warn: { color: Colors.warning, fontSize: 12, lineHeight: 18 },
  reason: {
    minHeight: 96, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.surface, color: Colors.text.primary,
    fontSize: 15, padding: 14, textAlignVertical: 'top',
  },
  linkBtn: { paddingVertical: 10, alignItems: 'center' },
  link: { color: Colors.cyan, fontSize: 13, fontWeight: '600' },
});
