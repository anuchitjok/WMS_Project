import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { focusManager, onlineManager } from '@tanstack/react-query';

/**
 * Tell react-query whether the device is online.
 *
 * Without this, react-query in React Native assumes it always is: a query made
 * with no connection fails instead of pausing, so screens show an error where
 * they should show "no connection", and mutations fire into the void.
 *
 * `isInternetReachable` is deliberately part of the test. A warehouse handheld
 * is very often associated with an access point that has no route out — a
 * "connected" radio is not a reachable server. Null means not yet determined,
 * which is treated as online so the first load is attempted rather than
 * blocked.
 */
export function startConnectivityWatch(): () => void {
  // setEventListener returns void; it installs the unsubscribe itself and calls
  // it when a later listener replaces this one.
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      setOnline(!!state.isConnected && state.isInternetReachable !== false);
    }),
  );

  // Refetch when the worker comes back to the app, not on every render.
  const sub = AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });

  return () => {
    sub.remove();
  };
}
