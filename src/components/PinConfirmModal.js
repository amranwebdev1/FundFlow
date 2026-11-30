import React, { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { useLock } from '../context/LockContext';
import { F } from '../theme/fonts';
import PinPad from './PinPad';
import Button from './Button';
import { waitText } from './LockOverlay';
import { verifyPin } from '../services/securityService';
import { toBnDigits } from '../utils/money';

export default function PinConfirmModal({ visible, title = 'পিন দিয়ে নিশ্চিত করুন', onCancel, onSuccess }) {
  const { colors, settings } = useApp();
  const { sec } = useLock();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));

  async function onPin(pin) {
    setBusy(true);
    try {
      const r = await verifyPin(pin);
      if (r.ok) {
        setError(null);
        onSuccess();
      } else if (r.lockedMs) {
        setError(`অনেকবার ভুল পিন। ${waitText(r.lockedMs, num)} পরে চেষ্টা করুন।`);
      } else {
        setError(`ভুল পিন। আর ${num(r.attemptsLeft ?? 0)}বার চেষ্টা করা যাবে।`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 20, color: colors.text, marginBottom: 20, textAlign: 'center' }}>{title}</Text>
        <PinPad length={sec?.pinLength || 4} onComplete={onPin} disabled={busy} />
        <View style={{ minHeight: 48, justifyContent: 'center', marginTop: 8 }}>
          {error ? <Text style={{ fontFamily: F.regular, color: colors.expense, textAlign: 'center' }}>{error}</Text> : null}
        </View>
        <Button title="বাতিল" variant="outline" onPress={onCancel} style={{ marginTop: 10, minWidth: 160 }} />
      </View>
    </Modal>
  );
}
