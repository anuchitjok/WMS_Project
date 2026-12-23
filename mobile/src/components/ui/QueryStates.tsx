import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { getT, interpolate, useT } from '../../i18n';

/**
 * The four states every data screen needs: loading, error, empty, content.
 *
 * Loading is not empty — empty means the server answered with nothing. A
 * refresh that fails while cached rows are on screen shows InlineError over the
 * content rather than replacing it, so a worker mid-task does not lose the list.
 */

export const LoadingState: React.FC<{ label?: string }> = ({ label }) => (
  <View style={styles.centre}>
    <ActivityIndicator color={Colors.cyan} size="large" />
    {label ? <Text style={styles.muted}>{label}</Text> : null}
  </View>
);

export const EmptyState: React.FC<{
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon = 'file-tray-outline', title, hint, actionLabel, onAction }) => (
  <View style={styles.centre}>
    <Ionicons name={icon} size={56} color={Colors.text.muted} />
    <Text style={styles.title}>{title}</Text>
    {hint ? <Text style={styles.muted}>{hint}</Text> : null}
    {actionLabel && onAction ? (
      <TouchableOpacity style={styles.btn} onPress={onAction} activeOpacity={0.8}>
        <Text style={styles.btnLabel}>{actionLabel}</Text>
      </TouchableOpacity>
    ) : null}
  </View>
);

export const ErrorState: React.FC<{ error: unknown; onRetry?: () => void }> = ({ error, onRetry }) => {
  const { m } = useT();
  const { title, detail } = describeError(error);
  return (
    <View style={styles.centre}>
      <Ionicons name="cloud-offline-outline" size={56} color={Colors.error} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.muted}>{detail}</Text>
      {onRetry ? (
        <TouchableOpacity style={styles.btn} onPress={onRetry} activeOpacity={0.8}>
          <Text style={styles.btnLabel}>{m.common.tryAgain}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

/** A failed refresh over content that is still usable. */
export const InlineError: React.FC<{ error: unknown; onRetry?: () => void }> = ({ error, onRetry }) => {
  const { m, t } = useT();
  const { title } = describeError(error);
  return (
    <View style={styles.inline}>
      <Ionicons name="warning-outline" size={16} color={Colors.warning} />
      <Text style={styles.inlineText} numberOfLines={2}>
        {t(m.errors.staleData, { title })}
      </Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry} hitSlop={8}>
          <Text style={styles.inlineAction}>{m.common.retry}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export const OfflineState: React.FC<{ label?: string }> = ({ label }) => {
  const { m } = useT();
  return (
    <View style={styles.centre}>
      <Ionicons name="wifi-outline" size={56} color={Colors.warning} />
      <Text style={styles.title}>{m.errors.offlineTitle}</Text>
      <Text style={styles.muted}>{label ?? m.errors.offlineHint}</Text>
    </View>
  );
};

/** A locked screen, so the reason is the permission and not a wall of 403s. */
export const NoAccessState: React.FC<{ what: string }> = ({ what }) => {
  const { m, t } = useT();
  return (
    <View style={styles.centre}>
      <Ionicons name="lock-closed-outline" size={56} color={Colors.text.muted} />
      <Text style={styles.title}>{m.errors.noAccessTitle}</Text>
      <Text style={styles.muted}>{t(m.errors.noAccessHint, { what })}</Text>
    </View>
  );
};

/**
 * Turn an axios error into something a worker can act on. The backend's own
 * message is preferred — it says things like which warehouse, or that a feature
 * is retired — and the HTTP status only fills the gaps.
 */
export function describeError(error: unknown): { title: string; detail: string } {
  // Not a hook: error mappers are called from mutation callbacks and Alert
  // handlers as well as from render, so the locale is read rather than observed.
  const { m } = getT();
  const e = error as
    | { response?: { status?: number; data?: { message?: unknown } }; message?: string }
    | undefined;
  const status = e?.response?.status;
  const raw = e?.response?.data?.message;
  const fromServer = Array.isArray(raw) ? raw.join('\n') : typeof raw === 'string' ? raw : undefined;

  // The backend's own message is preferred where there is one — it names the
  // warehouse, the retired feature or the conflicting row — and is NOT
  // translated: it comes from the server in the server's words.
  const pick = (k: { title: string; detail: string }, params?: Record<string, string | number>) => ({
    title: interpolate(k.title, params),
    detail: fromServer ?? interpolate(k.detail, params),
  });

  if (!status) return pick(m.errors.unreachable);
  switch (status) {
    case 400:
      return pick(m.errors.rejected);
    case 401:
      return pick(m.errors.signedOut);
    case 403:
      return pick(m.errors.forbidden);
    case 404:
      return pick(m.errors.notFound);
    case 409:
      return pick(m.errors.conflict);
    case 410:
      // @Retired endpoints answer this; the backend's message names the feature.
      return pick(m.errors.retired);
    case 429:
      return pick(m.errors.throttled);
    default:
      if (status >= 500) return pick(m.errors.server, { status });
      return pick(m.errors.unknown, { status });
  }
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  title: { color: Colors.text.primary, fontSize: 17, fontWeight: '700', textAlign: 'center', marginTop: 6 },
  muted: { color: Colors.text.secondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  btn: {
    marginTop: 14,
    backgroundColor: Colors.cyan,
    height: 48,
    minWidth: 160,
    paddingHorizontal: 24,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLabel: { color: Colors.bg, fontSize: 14, fontWeight: '800', letterSpacing: 1 },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderColor: 'rgba(245,158,11,0.35)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  inlineText: { color: Colors.text.secondary, fontSize: 12, flex: 1 },
  inlineAction: { color: Colors.warning, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
});
