import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Colors } from '../../theme/colors';
import { Badge } from '../ui/Badge';
import type { FulfillmentStatus } from '../../types/api';
import type { FulfillmentTask } from '../../types/entities';

/** Colour by what the status means for the worker, not by alphabet. */
export function fulfillmentVariant(status: FulfillmentStatus): 'success' | 'warning' | 'error' | 'info' | 'cyan' | 'default' {
  switch (status) {
    case 'ALLOCATED':
      return 'warning';
    case 'PICKING':
    case 'PACKING':
      return 'cyan';
    case 'PICKED':
    case 'PACKED':
    case 'READY_TO_SHIP':
      return 'info';
    case 'SHIPPED':
    case 'DELIVERED':
    case 'CLOSED':
      return 'success';
    case 'SHORT_PICK':
    case 'DAMAGED':
    case 'CANCELLED':
      return 'error';
    case 'HOLD':
    case 'RETURNED':
      return 'warning';
    default:
      return 'default';
  }
}

export const FulfillmentCard: React.FC<{ task: FulfillmentTask; onPress?: () => void }> = ({ task, onPress }) => {
  const lines = task.items?.length ?? 0;
  const done = task.items?.filter((i) => i.qtyPicked >= i.qtyRequested).length ?? 0;
  const pct = task.progressPct ?? (lines ? Math.round((done / lines) * 100) : 0);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={onPress ? 0.8 : 1} disabled={!onPress}>
      <View style={styles.row}>
        <Text style={styles.ref} numberOfLines={1}>{task.refNumber}</Text>
        <Badge label={task.status.replace(/_/g, ' ')} variant={fulfillmentVariant(task.status)} />
      </View>
      {task.requestRef ? <Text style={styles.sub}>Request {task.requestRef}</Text> : null}
      {lines ? (
        <>
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.min(100, Math.max(0, pct))}%` }]} />
          </View>
          <Text style={styles.lines}>
            {done} of {lines} {lines === 1 ? 'line' : 'lines'} picked
            {task.partialPick ? ' · partial' : ''}
          </Text>
        </>
      ) : (
        <Text style={styles.lines}>No lines on this task</Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.card, borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: Colors.border, gap: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ref: { color: Colors.cyan, fontSize: 14, fontWeight: '700', flex: 1 },
  sub: { color: Colors.text.secondary, fontSize: 13 },
  bar: { height: 6, borderRadius: 3, backgroundColor: Colors.surface, overflow: 'hidden', marginTop: 2 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: Colors.cyan },
  lines: { color: Colors.text.muted, fontSize: 12 },
});
