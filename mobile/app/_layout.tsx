import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/store/auth.store';
import { authService } from '../src/services/auth.service';
import { useScannerStore } from '../src/store/scanner.store';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 30_000 } },
});

export default function RootLayout() {
  const { setSession, setLoading } = useAuthStore();
  const loadPrefs = useScannerStore((s) => s.loadPrefs);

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
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#081120' } }}>
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
          </Stack>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
