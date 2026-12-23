import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, RefreshControl } from 'react-native';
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
import {
  useCompletePacking,
  usePackingTasks,
  usePickedTasks,
  useStartPacking,
  useUpdatePacking,
} from '../src/hooks/use-pr3';
import type { FulfillmentTask } from '../src/types/entities';

/**
 * Packing.
 *
 * Packing in this WMS is carton-level, not line-level: PackingSession holds a
 * carton count, a total weight and notes. There is no per-item "packed"
 * counter to tick off — the picked quantities are already fixed by picking, so
 * the screen shows them read-only and asks only for what packing records.
 *
 * completePacking is refused while any line holds stock that was never picked,
 * so that failure is reported as the server states it.
 */
export default function PackingScreen() {
  const router = useRouter();
  const can = useAuthStore((s) => s.can);
  const [openId, setOpenId] = useState<string | undefined>();

  const picked = usePickedTasks();
  const packing = usePackingTasks();
  const { refreshing, onRefresh } = useRefresh([
    qk.fulfillment.list({ status: 'PICKED' }),
    qk.fulfillment.list({ status: 'PACKING' }),
  ]);

  const tasks = useMemo(
    () => [...(packing.data ?? []), ...(picked.data ?? [])],
    [packing.data, picked.data],
  );
  const open = tasks.find((t) => t.id === openId);

  if (!can('fulfillment')) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="PACKING" onBack={() => router.back()} />
        <NoAccessState what="pack fulfillment tasks" />
      </SafeAreaView>
    );
  }

  if (open) {
    return <PackTask task={open} onDone={() => setOpenId(undefined)} />;
  }

  const loading = picked.data === undefined || packing.data === undefined;
  const error = picked.error ?? packing.error;

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title="PACKING" subtitle={loading ? undefined : `${tasks.length} to pack`} onBack={() => router.back()} />
      {error ? <InlineError error={error} onRetry={() => { picked.refetch(); packing.refetch(); }} /> : null}
      {loading ? (
        <LoadingState />
      ) : (
        <ScrollView
          contentContainerStyle={tasks.length ? S.detail : S.listEmpty}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        >
          {tasks.length === 0 ? (
            <EmptyState icon="cube-outline" title="Nothing to pack" hint="No task is picked or part-packed in your warehouses." />
          ) : (
            tasks.map((t) => (
              <TouchableOpacity key={t.id} style={S.card} onPress={() => setOpenId(t.id)}>
                <View style={S.row}>
                  <Text style={S.ref} numberOfLines={1}>{t.refNumber}</Text>
                  <Badge label={t.status.replace(/_/g, ' ')} variant={t.status === 'PACKING' ? 'cyan' : 'default'} />
                </View>
                <View style={S.metaRow}>
                  <Meta icon="document-text-outline" value={t.requestRef ?? '—'} />
                  <Meta icon="list-outline" value={`${t.items?.length ?? 0} lines`} />
                  {t.partialPick ? <Meta icon="warning-outline" value="partial pick" /> : null}
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function PackTask({ task, onDone }: { task: FulfillmentTask; onDone: () => void }) {
  const start = useStartPacking(task.id);
  const update = useUpdatePacking(task.id);
  const complete = useCompletePacking(task.id);

  const [cartons, setCartons] = useState('1');
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');
  const [sessionOpen, setSessionOpen] = useState(task.status === 'PACKING');

  const cartonsNum = Number(cartons);
  const weightNum = weight.trim() ? Number(weight) : undefined;
  const detailsValid =
    Number.isInteger(cartonsNum) && cartonsNum > 0 &&
    (weightNum === undefined || (Number.isFinite(weightNum) && weightNum > 0));

  const finish = () => {
    Alert.alert(
      'Complete packing?',
      `${task.refNumber} moves to PACKED. The server refuses this while any line still holds stock that was never picked.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete',
          onPress: () => {
            // Save the carton details first; only a saved session is completed.
            update.mutate(
              { cartonCount: cartonsNum, totalWeight: weightNum, notes: notes.trim() || undefined },
              {
                onSuccess: () =>
                  complete.mutate(undefined, {
                    onSuccess: () => {
                      Alert.alert('Packed', `${task.refNumber} is packed and the label is marked printed.`);
                      onDone();
                    },
                  }),
              },
            );
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title={task.refNumber} subtitle={`Packing · ${task.requestRef ?? ''}`} onBack={onDone} />
      <ScrollView contentContainerStyle={S.detail} keyboardShouldPersistTaps="handled">
        <Text style={S.sectionTitle}>PICKED LINES</Text>
        {(task.items ?? []).map((it) => (
          <View key={it.id} style={S.card}>
            <View style={S.row}>
              <Text style={S.ref} numberOfLines={1}>{it.product?.code ?? it.productId}</Text>
              <Text style={S.qty}>{it.qtyPicked} / {it.qtyRequested}</Text>
            </View>
            <Text style={S.name} numberOfLines={2}>{it.product?.name ?? '—'}</Text>
            {it.isShortPick ? <Text style={styles.warn}>Short-picked.</Text> : null}
          </View>
        ))}
        <Text style={S.note}>
          Quantities were fixed when the lines were picked; packing does not change them.
        </Text>

        {!sessionOpen ? (
          <>
            {start.error ? <InlineError error={start.error} /> : null}
            <Button
              label={start.isPending ? 'Starting…' : 'Start packing'}
              onPress={() => start.mutate(undefined, { onSuccess: () => setSessionOpen(true) })}
              size="lg"
              loading={start.isPending}
            />
          </>
        ) : (
          <View style={S.surface}>
            <Text style={S.sectionTitle}>CARTONS</Text>
            <TextInput
              style={styles.input}
              value={cartons}
              onChangeText={setCartons}
              keyboardType="number-pad"
              placeholder="1"
              placeholderTextColor={Colors.text.muted}
            />
            <Text style={S.sectionTitle}>TOTAL WEIGHT (KG, OPTIONAL)</Text>
            <TextInput
              style={styles.input}
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              placeholder="—"
              placeholderTextColor={Colors.text.muted}
            />
            <Text style={S.sectionTitle}>NOTES (OPTIONAL)</Text>
            <TextInput
              style={styles.notes}
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything the next person needs to know"
              placeholderTextColor={Colors.text.muted}
              multiline
            />
            {update.error ? <InlineError error={update.error} /> : null}
            {complete.error ? <InlineError error={complete.error} /> : null}
            <Button
              label={update.isPending || complete.isPending ? 'Completing…' : 'Complete packing'}
              onPress={finish}
              size="lg"
              loading={update.isPending || complete.isPending}
              disabled={!detailsValid}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 20, fontWeight: '800', textAlign: 'center', height: 54,
  },
  notes: {
    backgroundColor: Colors.bg, borderRadius: 10, borderWidth: 1, borderColor: Colors.border,
    color: Colors.text.primary, fontSize: 14, padding: 12, minHeight: 72, textAlignVertical: 'top',
  },
  warn: { color: Colors.warning, fontSize: 12 },
});
