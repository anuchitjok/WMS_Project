import React from 'react';
import { Text, FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../src/theme/colors';
import { Badge } from '../src/components/ui/Badge';
import { Meta, ReadOnlyNotice, ScreenHeader, sharedStyles as S } from '../src/components/ui/ScreenBits';
import { useCycleCounts } from '../src/hooks/use-pr3';
import { useRefresh } from '../src/hooks/use-refresh';
import { qk } from '../src/lib/query-keys';
import { EmptyState, ErrorState, InlineError, LoadingState } from '../src/components/ui/QueryStates';

/**
 * Cycle count — history only.
 *
 * Every write under /cycle-count answers 410 Gone (@Retired('Cycle Count')):
 * stock no longer changes through a count. Offering a "count" button here
 * would fail for every user, so the screen shows past counts and states
 * plainly that a count cannot be recorded from the app.
 */
export default function CycleCountScreen() {
  const { data, error, fetchStatus, refetch } = useCycleCounts();
  const { refreshing, onRefresh } = useRefresh([qk.cycleCount.list(undefined)]);

  if (data === undefined) {
    return (
      <SafeAreaView style={S.safe} edges={['top']}>
        <ScreenHeader title="CYCLE COUNT" subtitle="View only" />
        {error ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : fetchStatus === 'paused' ? (
          <EmptyState icon="wifi-outline" title="No connection" hint="Counts will load once the device is online." />
        ) : (
          <LoadingState />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <ScreenHeader title="CYCLE COUNT" subtitle={`${data.length} counts · view only`} />
      <ReadOnlyNotice>
        Counting has been retired in the WMS — stock now changes only through receiving, put-away, requests,
        fulfillment, returns and RTV. Past counts stay visible here, but a count cannot be recorded from the app.
      </ReadOnlyNotice>
      {error ? <InlineError error={error} onRetry={refetch} /> : null}
      <FlatList
        data={data}
        keyExtractor={(c) => c.id}
        contentContainerStyle={data.length ? S.list : S.listEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.cyan} />}
        ListEmptyComponent={
          <EmptyState icon="calculator-outline" title="No counts recorded" hint="Nothing has been counted for your warehouses." />
        }
        renderItem={({ item }) => (
          <View style={S.card}>
            <View style={S.row}>
              <Text style={S.ref} numberOfLines={1}>{item.refNumber ?? item.id}</Text>
              {item.status ? <Badge label={item.status.replace(/_/g, ' ')} variant="default" /> : null}
            </View>
            <View style={S.metaRow}>
              {item.lines ? <Meta icon="list-outline" value={`${item.lines.length} lines`} /> : null}
              {item.createdAt ? <Meta icon="time-outline" value={new Date(item.createdAt).toLocaleDateString()} /> : null}
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
