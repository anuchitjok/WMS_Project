import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/store/auth.store';
import { authService } from '../src/services/auth.service';
import { useScannerStore } from '../src/store/scanner.store';
import { startConnectivityWatch } from '../src/lib/online';
import { useAutoSync } from '../src/hooks/use-outbox';
import { useLocaleStore } from '../src/i18n';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 30_000,
      // 'offlineFirst': serve what is cached and PAUSE rather than fail when
      // there is no connection, so a screen shows "no connection" over its
      // last known data instead of an error over nothing.
      networkMode: 'offlineFirst',
    },
    mutations: {
      // A write is never retried automatically. Sending the same change twice
      // because an answer was slow is worse than telling the worker it failed;
      // scans that must survive a dropped connection go through the outbox,
      // which keeps one idempotency key per scan.
      retry: false,
      networkMode: 'online',
    },
  },
});

function Shell() {
  // Drains the scan queue when the device comes back online or the app comes
  // forward. Inside the provider, because it uses react-query.
  useAutoSync();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#081120' } }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}

export default function RootLayout() {
  const { setSession, setLoading } = useAuthStore();
  const loadPrefs = useScannerStore((s) => s.loadPrefs);
  const loadLocale = useLocaleStore((s) => s.loadLocale);

  useEffect(() => {
    (async () => {
      try {
        const session = await authService.restore();
        // setSession(null) also clears isLoading, so the router stops waiting
        // whether or not a session was restored.
        setSession(session?.user ?? null, session?.permissions ?? null);
      } catch {
        setLoading(false);
      }
    })();
    // Scanner preferences decide how the scan field behaves, so they are read
    // at boot rather than on the first scan.
    void loadPrefs();
    // The saved language, for the same reason: the login screen should already
    // be in the language this handset was last used in.
    void loadLocale();
    // react-query has to be told about connectivity: without this it assumes
    // the device is always online and fails queries instead of pausing them.
    return startConnectivityWatch();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <Shell />
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
