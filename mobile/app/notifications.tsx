import React from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../src/theme/colors';
import { Meta, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from '../src/hooks/use-pr3';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../src/components/ui/QueryStates';

export default function NotificationsScreen() {
  const { data, error, fetchStatus, refetch } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const { refreshing, onRefresh } = useRefresh([qk.notifications.list(undefined)]);

  if (data === undefined) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="NOTIFICATIONS" />
        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : fetchStatus === 'paused' ? (
          <EmptyState icon="wifi-outline" title="No connection" hint="Notifications will load once the device is online." />
        ) : (
          <LoadingState />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader
        title="NOTIFICATIONS"
        subtitle={data.unread ? `${data.unread} unread` : 'All read'}
        right={
          data.unread ? (
            <TouchableOpacity onPress={() => markAll.mutate()} disabled={markAll.isPending} hitSlop={10}>
              <Text style={styles.action}>{markAll.isPending ? '…' : 'READ ALL'}</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      {markAll.error ? <InlineError error={markAll.error} /> : null}
      <FlatList
        data={data.data}
        keyExtractor={(n) => n.id}
        contentContainerStyle={data.data.length ? S.list : S.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={
          <EmptyState icon="notifications-off-outline" title="Nothing here" hint="You have no notifications." />
        }
        renderItem={({ item }) => {
          const unread = !item.isRead;
          return (
            <TouchableOpacity
              style={[S.card, unread && styles.unread]}
              activeOpacity={unread ? 0.8 : 1}
              disabled={!unread || markRead.isPending}
              onPress={() => markRead.mutate(item.id)}
            >
              <View style={S.row}>
                <Text style={[styles.title, unread && styles.titleUnread]} numberOfLines={2}>
                  {item.title ?? item.type ?? 'Notification'}
                </Text>
                {unread ? <View style={styles.dot} /> : null}
              </View>
              {item.message || item.body ? (
                <Text style={styles.body} numberOfLines={4}>{item.message ?? item.body}</Text>
              ) : null}
              <View style={S.metaRow}>
                {item.type ? <Meta icon="pricetag-outline" value={item.type.replace(/_/g, ' ')} /> : null}
                {item.createdAt ? (
                  <Meta icon="time-outline" value={new Date(item.createdAt).toLocaleString()} />
                ) : null}
              </View>
              {unread ? <Text style={styles.hint}>Tap to mark as read</Text> : null}
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  action: { color: Colors.cyan, fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  unread: { borderColor: 'rgba(0,229,255,0.35)' },
  title: { color: Colors.text.secondary, fontSize: 15, fontWeight: '600', flex: 1, lineHeight: 20 },
  titleUnread: { color: Colors.text.primary, fontWeight: '700' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.cyan },
  body: { color: Colors.text.secondary, fontSize: 13, lineHeight: 19 },
  hint: { color: Colors.text.muted, fontSize: 11 },
});
