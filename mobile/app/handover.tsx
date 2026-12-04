import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Button } from '../src/components/ui/Button';
import { Meta, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { EmptyState, InlineError, LoadingState, NoAccessState } from '../src/components/ui/QueryStates';
import { useAuthStore } from '../src/store/auth.store';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import { useHandoverTasks, useIssueToRma } from '../src/hooks/use-pr3';
import type { HandoverTask } from '../src/services/fulfillment.service';

/**
 * Handover — giving the goods to the person who asked for them.
 *
 * The queue is READY_TO_SHIP and SHIPPED tasks only. Confirming a handover
 * closes the task, and from READY_TO_SHIP it also creates and dispatches the
 * shipment, which IS the goods issue — stock leaves the warehouse. That is
 * irreversible, so it is confirmed before it is sent and the screen says what
 * will happen.
 */
export default function HandoverScreen() {
  const router = useRouter();
  const can = useAuthStore((s) => s.can);
  const queue = useHandoverTasks();
  const { refreshing, onRefresh } = useRefresh([qk.fulfillment.handoverQueue()]);
  const [openId, setOpenId] = useState<string | undefined>();

  if (!can('fulfillment')) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="HANDOVER" onBack={() => router.back()} />
        <NoAccessState what="hand goods over" />
      </SafeAreaView>
    );
  }

  const open = queue.data?.find((t) => t.id === openId);
  if (open) return <ConfirmHandover task={open} onDone={() => setOpenId(undefined)} />;

  if (queue.data === undefined) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="HANDOVER" onBack={() => router.back()} />
        {queue.error ? <InlineError error={queue.error} onRetry={queue.refetch} /> : <LoadingState />}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title="HANDOVER" subtitle={`${queue.data.length} waiting`} onBack={() => router.back()} />
      {queue.error ? <InlineError error={queue.error} onRetry={queue.refetch} /> : null}
      <ScrollView
        contentContainerStyle={queue.data.length ? S.detail : S.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
      >
        {queue.data.length === 0 ? (
          <EmptyState icon="hand-left-outline" title="Nothing to hand over" hint="No task is ready to ship or shipped." />
        ) : (
          queue.data.map((t) => (
            <View key={t.id} style={S.card}>
              <View style={S.row}>
                <Text style={S.ref} numberOfLines={1}>{t.refNumber}</Text>
                <Badge label={t.status.replace(/_/g, ' ')} variant={t.status === 'SHIPPED' ? 'info' : 'cyan'} />
              </View>
              <Text style={S.name} numberOfLines={1}>
                {t.requester?.fullName ?? 'Requester unknown'}
                {t.deliveryMethod ? ` · ${t.deliveryMethod.replace(/_/g, ' ').toLowerCase()}` : ''}
              </Text>
              <View style={S.metaRow}>
                <Meta icon="document-text-outline" value={t.requestRef ?? '—'} />
                <Meta icon="list-outline" value={`${t.items?.length ?? 0} lines`} />
                {t.shipment?.trackingNumber ? <Meta icon="airplane-outline" value={t.shipment.trackingNumber} /> : null}
              </View>
              <Button label="Confirm handover" onPress={() => setOpenId(t.id)} variant="secondary" size="sm" />
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ConfirmHandover({ task, onDone }: { task: HandoverTask; onDone: () => void }) {
  const issue = useIssueToRma(task.id);
  const [receiver, setReceiver] = useState(task.requester?.fullName ?? task.shipment?.receiverName ?? '');
  const ready = receiver.trim().length >= 2;
  const willIssue = task.status === 'READY_TO_SHIP';

  const submit = () => {
    Alert.alert(
      'Confirm handover?',
      `${task.refNumber} will be closed against ${receiver.trim()}.` +
        (willIssue
          ? '\n\nThis task has not shipped yet, so confirming also dispatches it — the stock leaves the warehouse now. It cannot be undone from the app.'
          : '\n\nThe stock already left when the task was dispatched; this records who received it.'),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm handover',
          style: 'destructive',
          onPress: () =>
            issue.mutate(
              { receiver: receiver.trim() },
              {
                onSuccess: () => {
                  Alert.alert('Handed over', `${task.refNumber} is closed.`);
                  onDone();
                },
              },
            ),
        },
      ],
    );
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title={task.refNumber} subtitle="Handover" onBack={onDone} />
      <ScrollView contentContainerStyle={S.detail} keyboardShouldPersistTaps="handled">
        <View style={S.surface}>
          <Text style={S.sectionTitle}>REQUEST</Text>
          <Text style={S.name}>{task.requestRef ?? '—'}</Text>
          <View style={S.metaRow}>
            <Meta icon="person-outline" value={task.requester?.fullName ?? 'unknown'} />
            {task.deliveryMethod ? <Meta icon="car-outline" value={task.deliveryMethod.replace(/_/g, ' ')} /> : null}
          </View>
          {task.shipment ? (
            <View style={S.metaRow}>
              <Meta icon="cube-outline" value={task.shipment.refNumber ?? task.shipment.id} />
              {task.shipment.carrier ? <Meta icon="business-outline" value={task.shipment.carrier} /> : null}
              {task.shipment.trackingNumber ? <Meta icon="airplane-outline" value={task.shipment.trackingNumber} /> : null}
            </View>
          ) : null}
        </View>

        <Text style={S.sectionTitle}>LINES</Text>
        {(task.items ?? []).map((it) => (
          <View key={it.id} style={S.card}>
            <View style={S.row}>
              <Text style={S.ref} numberOfLines={1}>{it.product?.code ?? it.productId}</Text>
              <Text style={S.qty}>{it.qtyPicked} {it.product?.unit ?? ''}</Text>
            </View>
            <Text style={S.name} numberOfLines={2}>{it.product?.name ?? '—'}</Text>
          </View>
        ))}

        <View style={S.surface}>
          <Text style={S.sectionTitle}>RECEIVED BY</Text>
          <TextInput
            style={styles.input}
            value={receiver}
            onChangeText={setReceiver}
            placeholder="Full name of the person taking the goods"
            placeholderTextColor={Colors.text.muted}
            autoCapitalize="words"
          />
          <Text style={S.note}>
            The name is written into the task timeline and the audit log — it is the record of who took the goods.
          </Text>
          {willIssue ? (
            <Text style={styles.warn}>
              This task is only ready to ship. Confirming dispatches it as well, so the stock leaves now.
            </Text>
          ) : null}
          {issue.error ? <InlineError error={issue.error} /> : null}
          <Button
            label={issue.isPending ? 'Confirming…' : 'Confirm handover'}
            onPress={submit}
            variant={willIssue ? 'danger' : 'primary'}
            size="lg"
            loading={issue.isPending}
            disabled={!ready}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 16, paddingHorizontal: 14, height: 54,
  },
  warn: { color: Colors.warning, fontSize: 12, lineHeight: 18 },
});
