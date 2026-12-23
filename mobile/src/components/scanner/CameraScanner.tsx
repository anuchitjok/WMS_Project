import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';
import { Button } from '../ui/Button';
import { scanFeedback } from '../../lib/scan-feedback';
import { useScannerStore } from '../../store/scanner.store';

/**
 * The camera as a full-screen scanner, over whatever screen asked for it.
 *
 * It is the SECOND choice on purpose: a warehouse handheld has a laser or
 * imager that types into the focused field far faster and in worse light. The
 * camera is for a phone, or for a code the gun will not read.
 *
 * The same code is dropped inside the cooldown, because a camera fires
 * continuously while the barcode stays in frame.
 */
export const CameraScanner: React.FC<{
  visible: boolean;
  onClose: () => void;
  onScan: (code: string, symbology: string) => void;
  /** Close as soon as one code is read. False keeps scanning a batch. */
  once?: boolean;
  hint?: string;
}> = ({ visible, onClose, onScan, once = true, hint }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [count, setCount] = useState(0);
  const cooldownMs = useScannerStore((s) => s.prefs.cooldownMs);
  const last = useRef<{ code: string; at: number } | null>(null);

  const handle = ({ data, type }: { data: string; type: string }) => {
    const code = (data ?? '').trim();
    if (!code) return;
    const now = Date.now();
    if (last.current && last.current.code === code && now - last.current.at < Math.max(cooldownMs, 400)) {
      return; // the same label still in frame, not a second scan
    }
    last.current = { code, at: now };
    setCount((c) => c + 1);
    void scanFeedback('good');
    onScan(code, type);
    if (once) onClose();
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        {!permission ? (
          <View style={styles.centre}>
            <ActivityIndicator color={Colors.cyan} />
          </View>
        ) : !permission.granted ? (
          <View style={styles.centre}>
            <Ionicons name="camera-outline" size={56} color={Colors.text.muted} />
            <Text style={styles.title}>Camera access is off</Text>
            <Text style={styles.body}>
              The camera is only used to read barcodes while this screen is open. Nothing is recorded or sent
              anywhere.
            </Text>
            <Button label="Allow the camera" onPress={() => void requestPermission()} />
            <Button label="Use the scanner instead" onPress={onClose} variant="ghost" />
          </View>
        ) : (
          <CameraView
            style={StyleSheet.absoluteFill}
            enableTorch={torch}
            onBarcodeScanned={handle}
            barcodeScannerSettings={{
              barcodeTypes: ['code128', 'code39', 'code93', 'codabar', 'ean13', 'ean8', 'itf14', 'upc_a', 'upc_e', 'qr', 'datamatrix', 'pdf417'],
            }}
          >
            <View style={styles.overlay}>
              <View style={styles.frame}>
                <View style={[styles.corner, styles.tl]} />
                <View style={[styles.corner, styles.tr]} />
                <View style={[styles.corner, styles.bl]} />
                <View style={[styles.corner, styles.br]} />
              </View>
              <Text style={styles.hint}>{hint ?? 'Hold the barcode inside the frame'}</Text>
              {!once && count > 0 ? <Text style={styles.count}>{count} scanned</Text> : null}
            </View>
            <View style={styles.controls}>
              <TouchableOpacity
                style={[styles.ctrl, torch && styles.ctrlOn]}
                onPress={() => setTorch((t) => !t)}
                hitSlop={12}
              >
                <Ionicons name={torch ? 'flash' : 'flash-outline'} size={26} color={torch ? Colors.bg : Colors.text.primary} />
                <Text style={[styles.ctrlLabel, torch && { color: Colors.bg }]}>Light</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ctrl} onPress={onClose} hitSlop={12}>
                <Ionicons name="close" size={26} color={Colors.text.primary} />
                <Text style={styles.ctrlLabel}>Close</Text>
              </TouchableOpacity>
            </View>
          </CameraView>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14, backgroundColor: Colors.bg },
  title: { color: Colors.text.primary, fontSize: 18, fontWeight: '800' },
  body: { color: Colors.text.secondary, fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 8 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: 280, height: 190 },
  corner: { position: 'absolute', width: 28, height: 28, borderColor: Colors.cyan, borderWidth: 4 },
  tl: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  tr: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  bl: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  br: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  hint: { color: '#fff', fontSize: 15, marginTop: 28, textAlign: 'center', paddingHorizontal: 32 },
  count: { color: Colors.cyan, fontSize: 15, fontWeight: '800', marginTop: 10 },
  // Big targets, low down, reachable with a thumb in a glove.
  controls: { position: 'absolute', left: 0, right: 0, bottom: 36, flexDirection: 'row', justifyContent: 'center', gap: 20 },
  ctrl: {
    width: 92, height: 92, borderRadius: 18, backgroundColor: 'rgba(17,24,39,0.9)',
    borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  ctrlOn: { backgroundColor: Colors.warning, borderColor: Colors.warning },
  ctrlLabel: { color: Colors.text.secondary, fontSize: 12, fontWeight: '700' },
});
