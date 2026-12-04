import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';

/** The header every operations screen uses, with an optional back arrow. */
export const ScreenHeader: React.FC<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}> = ({ title, subtitle, onBack, right }) => (
  <View style={styles.header}>
    {onBack ? (
      <TouchableOpacity onPress={onBack} hitSlop={12} style={{ paddingRight: 12 }}>
        <Ionicons name="chevron-back" size={26} color={Colors.text.primary} />
      </TouchableOpacity>
    ) : null}
    <View style={{ flex: 1 }}>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={styles.sub} numberOfLines={1}>{subtitle}</Text> : null}
    </View>
    {right}
  </View>
);

/** A small icon-and-value pair; the workhorse of every card on the floor. */
export const Meta: React.FC<{ icon: keyof typeof Ionicons.glyphMap; value: string }> = ({ icon, value }) => (
  <View style={styles.meta}>
    <Ionicons name={icon} size={14} color={Colors.text.muted} />
    <Text style={styles.metaText} numberOfLines={1}>{value}</Text>
  </View>
);

/**
 * Says a screen can only be looked at, and why. Used where the backend has
 * retired the write path, so there is nothing to offer but the history.
 */
export const ReadOnlyNotice: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={styles.notice}>
    <Ionicons name="information-circle-outline" size={20} color={Colors.info} />
    <Text style={styles.noticeText}>{children}</Text>
  </View>
);

export const sharedStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.bg },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  listEmpty: { flexGrow: 1 },
  detail: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
  card: {
    backgroundColor: Colors.card, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.border, gap: 7,
  },
  surface: {
    backgroundColor: Colors.surface, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: Colors.border, gap: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  ref: { color: Colors.cyan, fontSize: 14, fontWeight: '700', flex: 1 },
  name: { color: Colors.text.primary, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  qty: { color: Colors.text.primary, fontSize: 16, fontWeight: '800' },
  metaRow: { flexDirection: 'row', gap: 16, flexWrap: 'wrap' },
  sectionTitle: {
    color: Colors.text.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginTop: 6,
  },
  note: { color: Colors.text.secondary, fontSize: 12, lineHeight: 18 },
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  sub: { color: Colors.text.secondary, fontSize: 13, marginTop: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  metaText: { color: Colors.text.secondary, fontSize: 12 },
  notice: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start',
    backgroundColor: 'rgba(56,189,248,0.1)', borderColor: 'rgba(56,189,248,0.3)',
    borderWidth: 1, borderRadius: 10, padding: 14, marginHorizontal: 16, marginBottom: 12,
  },
  noticeText: { color: Colors.text.secondary, fontSize: 13, lineHeight: 19, flex: 1 },
});
