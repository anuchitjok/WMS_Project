import * as Haptics from 'expo-haptics';
import { useScannerStore } from '../store/scanner.store';

/**
 * What the worker feels when a scan lands.
 *
 * Haptics only, deliberately: an audible beep needs an audio package and a
 * sound file, and neither is in this project. Gloves and ear defenders make
 * vibration the more reliable of the two anyway — see docs/SCANNING.md for
 * what adding a beep would take.
 */
export async function scanFeedback(tone: 'good' | 'warn' | 'bad'): Promise<void> {
  if (!useScannerStore.getState().prefs.haptics) return;
  try {
    if (tone === 'good') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (tone === 'warn') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      // A second buzz: a failed scan must be unmistakable on a noisy floor.
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
  } catch {
    // A device with no haptic motor must not break the scan path.
  }
}
