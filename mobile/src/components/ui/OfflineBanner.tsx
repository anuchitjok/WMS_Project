import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { onlineManager } from '@tanstack/react-query';
import { Colors } from '../../theme/colors';
import { useT } from '../../i18n';
import { useOutboxCounts } from '../../hooks/use-outbox';

/**
 * One line, on every operations screen, that answers two questions a worker
 * walking a warehouse keeps asking: is this thing connected, and is any of my
 * work still sitting on the device?
 *
 * It stays out of the way when there is nothing to say.
 */
export const OfflineBanner: React.FC = () => {
  const router = useRouter();
  const { m, t } = useT();
  const online = onlineManager.isOnline();
  const { data } = useOutboxCounts();
  const pending = data?.pending ?? 0;
  const failed = data?.failed ?? 0;

  if (online && !pending && !failed) return null;

  const tone = failed ? 'bad' : online ? 'info' : 'warn';
  return (
    <TouchableOpacity
      style={[styles.bar, tone === 'bad' ? styles.bad : tone === 'warn' ? styles.warn : styles.info]}
      onPress={() => router.push('/outbox')}
      activeOpacity={0.8}
      disabled={!pending && !failed}
    >
      <Ionicons
        name={!online ? 'cloud-offline-outline' : failed ? 'alert-circle-outline' : 'cloud-upload-outline'}
        size={18}
        color={tone === 'bad' ? Colors.error : tone === 'warn' ? Colors.warning : Colors.info}
      />
      <Text style={styles.text} numberOfLines={2}>
        {!online && pending
          ? t(pending === 1 ? m.banner.offlineQueued : m.banner.offlineQueuedMany, { n: pending })
          : !online
            ? m.banner.offlineEmpty
            : failed
              ? t(failed === 1 ? m.banner.refused : m.banner.refusedMany, { n: failed })
              : t(pending === 1 ? m.banner.syncing : m.banner.syncingMany, { n: pending })}
      </Text>
      {pending || failed ? <Ionicons name="chevron-forward" size={16} color={Colors.text.muted} /> : null}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 14, paddingVertical: 11,
    borderRadius: 10, borderWidth: 1,
  },
  info: { borderColor: 'rgba(56,189,248,0.3)', backgroundColor: 'rgba(56,189,248,0.08)' },
  warn: { borderColor: 'rgba(245,158,11,0.3)', backgroundColor: 'rgba(245,158,11,0.08)' },
  bad: { borderColor: 'rgba(239,68,68,0.3)', backgroundColor: 'rgba(239,68,68,0.08)' },
  text: { flex: 1, color: Colors.text.secondary, fontSize: 12, fontWeight: '600', lineHeight: 17 },
});
