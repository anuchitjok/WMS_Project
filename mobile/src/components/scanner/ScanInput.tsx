import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { Colors } from '../../theme/colors';
import { CameraScanner } from './CameraScanner';
import { useScannerStore } from '../../store/scanner.store';
import { scanFeedback } from '../../lib/scan-feedback';

interface ScanInputProps {
  value: string;
  onChangeText: (text: string) => void;
  /**
   * A code has been scanned or entered. Fired by the hardware scanner's
   * trailing Enter, by the camera, or by the keyboard's done key — the caller
   * does not need to know which.
   */
  onScan: (code: string) => void;
  placeholder?: string;
  label?: string;
  /** Clear the field after a scan. On for a repeated scan, off for a form field. */
  clearOnScan?: boolean;
  /** Give this field the hardware scanner while the screen is open. */
  autoFocus?: boolean;
  hint?: string;
  editable?: boolean;
}

/**
 * The scan field.
 *
 * A warehouse handheld (Zebra, Honeywell, Datalogic and the rest) works as a
 * KEYBOARD WEDGE: it types the barcode into whatever field has focus and then
 * sends Enter. So the field that matters is the focused one, and `Enter` is the
 * scan — which is why this keeps itself focused, submits on Enter, and does not
 * blur afterwards. No native module, no vendor SDK, nothing to install on the
 * gun beyond its normal wedge mode.
 *
 * The camera is the fallback for a phone, behind the button.
 *
 * Two kinds of double scan are dropped: the trigger held down (the same code
 * again inside the cooldown) and a wedge that sends both a newline and a
 * keyboard submit (two submits in the same instant).
 */
export const ScanInput: React.FC<ScanInputProps> = ({
  value,
  onChangeText,
  onScan,
  placeholder = 'Scan, or type and press Enter',
  label,
  clearOnScan = true,
  autoFocus = true,
  hint,
  editable = true,
}) => {
  const ref = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const [camera, setCamera] = useState(false);
  const [dropped, setDropped] = useState<string | null>(null);
  const last = useRef<{ code: string; at: number } | null>(null);
  const { keepFocus, cooldownMs } = useScannerStore((s) => s.prefs);

  // Take the scanner back whenever the screen comes forward, and only then:
  // a field on a screen the worker has left must not swallow a scan.
  useFocusEffect(
    useCallback(() => {
      if (!autoFocus || !keepFocus || !editable) return;
      const t = setTimeout(() => ref.current?.focus(), 120);
      return () => clearTimeout(t);
    }, [autoFocus, keepFocus, editable]),
  );

  useEffect(() => {
    if (!dropped) return;
    const t = setTimeout(() => setDropped(null), 1600);
    return () => clearTimeout(t);
  }, [dropped]);

  const submit = (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    const now = Date.now();
    if (last.current && last.current.code === code && now - last.current.at < cooldownMs) {
      // Held trigger, or a wedge that submitted twice. Say so rather than
      // silently doing nothing — a worker needs to know it was not a miss.
      setDropped(code);
      void scanFeedback('warn');
      if (clearOnScan) onChangeText('');
      return;
    }
    last.current = { code, at: now };
    if (clearOnScan) onChangeText('');
    onScan(code);
    // Keep the gun pointed at this field for the next unit.
    if (autoFocus && keepFocus) setTimeout(() => ref.current?.focus(), 30);
  };

  return (
    <View style={styles.container}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputRow, focused && styles.focused, !editable && styles.disabled]}>
        <Ionicons
          name="barcode-outline"
          size={24}
          color={focused ? Colors.cyan : Colors.text.muted}
          style={styles.icon}
        />
        <TextInput
          ref={ref}
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.text.muted}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          returnKeyType="done"
          // The wedge's Enter arrives here. Not blurring keeps the next scan
          // in this field without the worker touching the screen.
          blurOnSubmit={false}
          submitBehavior="submit"
          onSubmitEditing={(e) => submit(e.nativeEvent.text ?? value)}
        />
        <TouchableOpacity
          onPress={() => setCamera(true)}
          style={styles.scanBtn}
          activeOpacity={0.75}
          disabled={!editable}
          accessibilityLabel="Scan with the camera"
          hitSlop={8}
        >
          <Ionicons name="camera-outline" size={26} color={Colors.bg} />
        </TouchableOpacity>
      </View>
      {dropped ? (
        <Text style={styles.dropped}>
          {dropped} was already scanned a moment ago — ignored.
        </Text>
      ) : (
        <Text style={styles.hint}>
          {hint ?? (focused ? 'Ready — pull the trigger, or type and press Enter' : 'Tap the field to give the scanner focus')}
        </Text>
      )}

      <CameraScanner
        visible={camera}
        onClose={() => setCamera(false)}
        onScan={(code) => submit(code)}
        hint={label ? `Scan the ${label.toLowerCase()}` : undefined}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginBottom: 16, gap: 6 },
  label: {
    color: Colors.text.secondary, fontSize: 12, fontWeight: '700',
    letterSpacing: 0.5, textTransform: 'uppercase',
  },
  // 64 high: a gloved finger, and big enough to hit while walking.
  inputRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface,
    borderRadius: 12, borderWidth: 1, borderColor: Colors.border, height: 64,
  },
  focused: { borderColor: Colors.cyan, borderWidth: 2 },
  disabled: { opacity: 0.5 },
  icon: { paddingHorizontal: 14 },
  input: { flex: 1, color: Colors.text.primary, fontSize: 18, fontWeight: '600' },
  scanBtn: {
    backgroundColor: Colors.cyan, width: 64, height: 62, alignItems: 'center', justifyContent: 'center',
    borderTopRightRadius: 11, borderBottomRightRadius: 11,
  },
  hint: { color: Colors.text.muted, fontSize: 11 },
  dropped: { color: Colors.warning, fontSize: 12, fontWeight: '600' },
});
