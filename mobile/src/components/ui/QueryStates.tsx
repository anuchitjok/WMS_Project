import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';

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
  const { title, detail } = describeError(error);
  return (
    <View style={styles.centre}>
      <Ionicons name="cloud-offline-outline" size={56} color={Colors.error} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.muted}>{detail}</Text>
      {onRetry ? (
        <TouchableOpacity style={styles.btn} onPress={onRetry} activeOpacity={0.8}>
          <Text style={styles.btnLabel}>TRY AGAIN</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

/** A failed refresh over content that is still usable. */
export const InlineError: React.FC<{ error: unknown; onRetry?: () => void }> = ({ error, onRetry }) => {
  const { title } = describeError(error);
  return (
    <View style={styles.inline}>
      <Ionicons name="warning-outline" size={16} color={Colors.warning} />
      <Text style={styles.inlineText} numberOfLines={2}>
        {title} — showing saved data.
      </Text>
      {onRetry ? (
        <TouchableOpacity onPress={onRetry} hitSlop={8}>
          <Text style={styles.inlineAction}>RETRY</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export const OfflineState: React.FC<{ label?: string }> = ({ label }) => (
  <View style={styles.centre}>
    <Ionicons name="wifi-outline" size={56} color={Colors.warning} />
    <Text style={styles.title}>No connection</Text>
    <Text style={styles.muted}>{label ?? 'This will load when the device is back on the network.'}</Text>
  </View>
);

/** A locked screen, so the reason is the permission and not a wall of 403s. */
export const NoAccessState: React.FC<{ what: string }> = ({ what }) => (
  <View style={styles.centre}>
    <Ionicons name="lock-closed-outline" size={56} color={Colors.text.muted} />
    <Text style={styles.title}>Not permitted</Text>
    <Text style={styles.muted}>Your account does not have access to {what}. Ask a supervisor if you need it.</Text>
  </View>
);

/**
 * Turn an axios error into something a worker can act on. The backend's own
 * message is preferred — it says things like which warehouse, or that a feature
 * is retired — and the HTTP status only fills the gaps.
 */
export function describeError(error: unknown): { title: string; detail: string } {
  const e = error as
    | { response?: { status?: number; data?: { message?: unknown } }; message?: string }
    | undefined;
  const status = e?.response?.status;
  const raw = e?.response?.data?.message;
  const fromServer = Array.isArray(raw) ? raw.join('\n') : typeof raw === 'string' ? raw : undefined;

  if (!status) {
    return {
      title: 'Cannot reach the server',
      detail: fromServer ?? 'Check the device network, then try again.',
    };
  }
  switch (status) {
    case 400:
      return { title: 'The server rejected this', detail: fromServer ?? 'Some of the values sent are not valid.' };
    case 401:
      return { title: 'Signed out', detail: fromServer ?? 'Sign in again to continue.' };
    case 403:
      return { title: 'Not permitted', detail: fromServer ?? 'Your account may not cover this warehouse.' };
    case 404:
      return { title: 'Not found', detail: fromServer ?? 'It may have been moved or removed.' };
    case 409:
      return { title: 'Someone changed this first', detail: fromServer ?? 'Reload to see the current state.' };
    case 410:
      // @Retired endpoints answer this; the backend's message names the feature.
      return { title: 'This feature is retired', detail: fromServer ?? 'Stock now changes through other workflows.' };
    case 429:
      return { title: 'Too many attempts', detail: fromServer ?? 'Wait a moment and try again.' };
    default:
      if (status >= 500) return { title: 'The server had a problem', detail: fromServer ?? `HTTP ${status}.` };
      return { title: `Request failed (${status})`, detail: fromServer ?? '' };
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
