import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { useT } from '../../i18n';
import { describeScan } from '../../services/scan.service';
import type { ScanAttempt } from '../../hooks/use-scan';

/**
 * What came of the last scan.
 *
 * Three outcomes, and the difference between them matters on the floor:
 *
 *  - QUEUED: the server has not seen it. Shown as waiting, never as done,
 *    whatever the work was. This is the case the spec is strictest about.
 *  - accepted: the server did it.
 *  - refused: the server answered and said no, with its own words kept.
 */
export const ScanResultCard: React.FC<{
  attempt: ScanAttempt | undefined;
  pending?: boolean;
}> = ({ attempt, pending }) => {
  const { m } = useT();
  if (pending) return <Text style={styles.note}>{m.scan.sending}</Text>;
  if (!attempt) return null;

  if (attempt.queued) {
    return (
      <View style={[styles.card, styles.queued]}>
        <Ionicons name="cloud-offline-outline" size={22} color={Colors.info} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{m.scan.queued.title}</Text>
          <Text style={styles.note}>
            {attempt.reason === 'offline' ? m.scan.queued.offline : m.scan.queued.unreachable}
            {' '}
            {m.scan.queued.willGoUp}
          </Text>
        </View>
      </View>
    );
  }

  const code = attempt.outcome.result ?? attempt.outcome.event?.result;
  const shown = describeScan(code, attempt.outcome.message ?? attempt.outcome.event?.message);
  return (
    <View
      style={[
        styles.card,
        shown.tone === 'good' ? styles.good : shown.tone === 'warn' ? styles.warn : styles.bad,
      ]}
    >
      <Ionicons
        name={shown.tone === 'good' ? 'checkmark-circle' : shown.tone === 'warn' ? 'alert-circle' : 'close-circle'}
        size={22}
        color={shown.tone === 'good' ? Colors.success : shown.tone === 'warn' ? Colors.warning : Colors.error}
      />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{shown.title}</Text>
        {shown.detail ? <Text style={styles.note}>{shown.detail}</Text> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    borderRadius: 10, borderWidth: 1, padding: 12, marginBottom: 6,
  },
  good: { borderColor: 'rgba(34,197,94,0.35)', backgroundColor: 'rgba(34,197,94,0.08)' },
  warn: { borderColor: 'rgba(245,158,11,0.35)', backgroundColor: 'rgba(245,158,11,0.08)' },
  bad: { borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.08)' },
  queued: { borderColor: 'rgba(56,189,248,0.35)', backgroundColor: 'rgba(56,189,248,0.08)' },
  title: { color: Colors.text.primary, fontSize: 14, fontWeight: '700' },
  note: { color: Colors.text.secondary, fontSize: 12, lineHeight: 18 },
});
