import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Fingerprint, Lock } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { useLock } from '../context/LockContext';
import { F } from '../theme/fonts';
import PinPad from './PinPad';
import Button from './Button';
import { authenticateBiometric, getLockoutMs, recoverWithCode, verifyPin } from '../services/securityService';
import { toBnDigits } from '../utils/money';
import { toast } from '../utils/toast';

export function waitText(ms, num) {
  const s = Math.ceil(ms / 1000);
  return s >= 60 ? `${num(Math.ceil(s / 60))} মিনিট` : `${num(s)} সেকেন্ড`;
}

export default function LockOverlay() {
  const { colors, settings } = useApp();
  const { sec, locked, unlock, refresh, setAuthBusy } = useLock();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));

  const [error, setError] = useState(null);
  const [waitMs, setWaitMs] = useState(0);
  const [recovering, setRecovering] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!locked) return;
    setError(null);
    setRecovering(false);
    setCode('');
    getLockoutMs().then(setWaitMs).catch(() => {});
  }, [locked]);

  useEffect(() => {
    if (waitMs <= 0) return undefined;
    const t = setInterval(() => setWaitMs((m) => Math.max(0, m - 1000)), 1000);
    return () => clearInterval(t);
  }, [waitMs > 0]);

  const tryBio = useCallback(async () => {
    setAuthBusy(true);
    try {
      if (await authenticateBiometric()) unlock();
    } finally {
      setTimeout(() => setAuthBusy(false), 800);
    }
  }, [setAuthBusy, unlock]);

  useEffect(() => {
    if (locked && sec?.bioEnabled) tryBio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  async function onPin(pin) {
    const r = await verifyPin(pin);
    if (r.ok) {
      setError(null);
      unlock();
    } else if (r.lockedMs) {
      setWaitMs(r.lockedMs);
      setError(null);
    } else {
      setError(r.error || `ভুল পিন। আর ${num(r.attemptsLeft)}বার চেষ্টা করা যাবে।`);
    }
  }

  async function onRecover() {
    setBusy(true);
    try {
      const r = await recoverWithCode(code);
      if (r.ok) {
        await refresh();
        unlock();
        toast('লক বন্ধ হয়েছে। সেটিংসে গিয়ে নতুন পিন দিন।');
      } else if (r.lockedMs) {
        setWaitMs(r.lockedMs);
      } else {
        setError(r.error || `কোড ভুল। আর ${num(r.attemptsLeft)}বার চেষ্টা করা যাবে।`);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={locked} animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <Lock size={28} color="#fff" />
        </View>
        <Text style={{ fontFamily: F.bold, fontSize: 24, color: colors.text }}>FundFlow</Text>

        {recovering ? (
          <View style={{ width: '100%', marginTop: 20 }}>
            <Text style={{ fontFamily: F.semi, fontSize: 15, color: colors.text, textAlign: 'center', marginBottom: 6 }}>রিকভারি কোড দিন</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, textAlign: 'center', marginBottom: 12 }}>
              পিন চালুর সময় পাওয়া ১২ অক্ষরের কোড। সঠিক হলে লক বন্ধ হবে, ডেটা অক্ষত থাকবে।
            </Text>
            <TextInput
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="XXXX-XXXX-XXXX"
              placeholderTextColor={colors.textMuted}
              maxLength={14}
              style={{
                fontSize: 20, letterSpacing: 2, textAlign: 'center', color: colors.text, backgroundColor: colors.surface,
                borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 12,
              }}
            />
            {waitMs > 0 ? (
              <Text style={{ fontFamily: F.semi, color: colors.expense, textAlign: 'center', marginTop: 10 }}>
                অনেকবার ভুল হয়েছে। {waitText(waitMs, num)} পরে চেষ্টা করুন।
              </Text>
            ) : error ? (
              <Text style={{ fontFamily: F.regular, color: colors.expense, textAlign: 'center', marginTop: 10 }}>{error}</Text>
            ) : null}
            <Button title="যাচাই করুন" onPress={onRecover} loading={busy} disabled={waitMs > 0 || code.trim().length < 12} style={{ marginTop: 14 }} />
            <Button title="পিন দিয়ে ঢুকি" variant="outline" onPress={() => { setRecovering(false); setError(null); }} style={{ marginTop: 10 }} />
          </View>
        ) : (
          <>
            <Text style={{ fontFamily: F.regular, fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: 22 }}>
              {waitMs > 0 ? 'কিছুক্ষণ অপেক্ষা করুন' : 'পিন দিয়ে খুলুন'}
            </Text>
            <PinPad
              length={sec?.pinLength || 4}
              onComplete={onPin}
              disabled={waitMs > 0}
              left={sec?.bioEnabled ? { onPress: tryBio, node: <Fingerprint size={28} color={colors.primary} /> } : null}
            />
            <View style={{ height: 44, justifyContent: 'center', marginTop: 8 }}>
              {waitMs > 0 ? (
                <Text style={{ fontFamily: F.semi, color: colors.expense, textAlign: 'center' }}>
                  অনেকবার ভুল পিন। {waitText(waitMs, num)} পরে আবার চেষ্টা করুন।
                </Text>
              ) : error ? (
                <Text style={{ fontFamily: F.regular, color: colors.expense, textAlign: 'center' }}>{error}</Text>
              ) : null}
            </View>
            <Pressable onPress={() => { setRecovering(true); setError(null); }} style={{ padding: 10 }}>
              <Text style={{ fontFamily: F.semi, color: colors.primary }}>পিন ভুলে গেছেন?</Text>
            </Pressable>
          </>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}
