import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useApp } from '../../src/context/AppContext';
import { useLock } from '../../src/context/LockContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import PinPad from '../../src/components/PinPad';
import Button from '../../src/components/Button';
import ChoiceRow from '../../src/components/ChoiceRow';
import { waitText } from '../../src/components/LockOverlay';
import {
  changePin, disableLock, pinProblem, regenerateRecovery, setupPin, verifyPin,
} from '../../src/services/securityService';
import { toBnDigits } from '../../src/utils/money';
import { toast } from '../../src/utils/toast';

const TITLES = {
  setup: 'পিন লক চালু করুন',
  change: 'পিন বদলান',
  disable: 'পিন লক বন্ধ করুন',
  recovery: 'নতুন রিকভারি কোড',
};

export default function PinFlow() {
  const { colors, settings } = useApp();
  const router = useRouter();
  const { refresh } = useLock();
  const { mode } = useLocalSearchParams();
  const m = TITLES[String(mode)] ? String(mode) : 'setup';
  const { sec } = useLock();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));

  const [step, setStep] = useState(m === 'setup' ? 'choose' : 'current');
  const [len, setLen] = useState(m === 'setup' ? 4 : sec.pinLength);
  const [oldPin, setOldPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [code, setCode] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  function showFail(r) {
    if (r.lockedMs) setError(`অনেকবার ভুল পিন। ${waitText(r.lockedMs, num)} পরে আবার চেষ্টা করুন।`);
    else setError(`ভুল পিন। আর ${num(r.attemptsLeft ?? 0)}বার চেষ্টা করা যাবে।`);
  }

  async function onCurrent(pin) {
    setError(null);
    setBusy(true);
    try {
      if (m === 'disable') {
        const r = await disableLock(pin);
        if (!r.ok) return showFail(r);
        await refresh();
        toast('পিন লক বন্ধ হয়েছে।');
        return router.back();
      }
      if (m === 'recovery') {
        const r = await regenerateRecovery(pin);
        if (!r.ok) return showFail(r);
        setCode(r.code);
        return setStep('code');
      }
      // change: আগে শুধু যাচাই
      const r = await verifyPin(pin);
      if (!r.ok) return showFail(r);
      setOldPin(pin);
      return setStep('choose');
    } catch (e) {
      return setError(e.message || 'ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  }

  function onNew(pin) {
    const problem = pinProblem(pin, len);
    if (problem) return setError(problem);
    setError(null);
    setFirstPin(pin);
    return setStep('confirm');
  }

  async function onConfirm(pin) {
    if (pin !== firstPin) {
      setError('দুটি পিন মেলেনি। আবার নতুন পিন দিন।');
      setFirstPin('');
      return setStep('new');
    }
    setError(null);
    setBusy(true);
    try {
      if (m === 'setup') {
        const c = await setupPin(pin, len);
        await refresh();
        setCode(c);
        return setStep('code');
      }
      const r = await changePin(oldPin, pin, len);
      if (!r.ok) return showFail(r);
      await refresh();
      toast('পিন বদলানো হয়েছে।');
      return router.back();
    } catch (e) {
      return setError(e.message || 'ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    try {
      await Clipboard.setStringAsync(code);
      toast('কোড কপি হয়েছে। নিরাপদ জায়গায় লিখে রেখে ক্লিপবোর্ড থেকে মুছে ফেলুন।');
    } catch (e) {
      toast('কপি করা যায়নি।');
    }
  }

  const heading = {
    choose: 'পিনের দৈর্ঘ্য বাছুন',
    current: 'বর্তমান পিন দিন',
    new: `নতুন ${num(len)} অঙ্কের পিন দিন`,
    confirm: 'পিনটি আবার দিন',
    code: 'আপনার রিকভারি কোড',
  }[step];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={TITLES[m]} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginBottom: 6, textAlign: 'center' }}>{heading}</Text>

        {step === 'choose' ? (
          <View style={{ width: '100%', marginTop: 12 }}>
            <ChoiceRow
              label="কত অঙ্কের পিন?"
              hint="৬ অঙ্ক বেশি নিরাপদ।"
              value={String(len)}
              onChange={(v) => setLen(Number(v))}
              options={[
                { value: '4', label: '৪ অঙ্ক' },
                { value: '6', label: '৬ অঙ্ক' },
              ]}
            />
            <Button title="চালিয়ে যান" onPress={() => { setError(null); setStep('new'); }} />
          </View>
        ) : null}

        {step === 'current' || step === 'new' || step === 'confirm' ? (
          <View style={{ marginTop: 18, alignItems: 'center' }}>
            <PinPad
              key={step}
              length={step === 'current' ? sec.pinLength : len}
              onComplete={step === 'current' ? onCurrent : step === 'new' ? onNew : onConfirm}
              disabled={busy}
            />
            <View style={{ minHeight: 48, justifyContent: 'center', marginTop: 8 }}>
              {error ? <Text style={{ fontFamily: F.regular, color: colors.expense, textAlign: 'center' }}>{error}</Text> : null}
            </View>
          </View>
        ) : null}

        {step === 'code' && code ? (
          <View style={{ width: '100%', marginTop: 8 }}>
            <View style={{ backgroundColor: colors.surface, borderColor: colors.primary, borderWidth: 2, borderRadius: 16, padding: 20, alignItems: 'center' }}>
              <Text selectable style={{ fontSize: 28, letterSpacing: 3, color: colors.text, fontWeight: '700' }}>{code}</Text>
            </View>
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.expense, marginTop: 14 }}>
              এই কোড আর কখনো দেখানো হবে না।
            </Text>
            <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 6 }}>
              এখনই কাগজে লিখে নিরাপদ জায়গায় রাখুন। পিন ভুলে গেলে এই কোড দিয়ে লক বন্ধ করা যাবে। কোড ও পিন দুটোই হারালে লক সরানোর একমাত্র উপায় Expo Go-র ডেটা মোছা, যা অ্যাপের সব ডেটাও মুছে দেবে।
            </Text>
            <Button title="কোড কপি করুন" variant="outline" onPress={copyCode} style={{ marginTop: 14 }} />
            <Button title="লিখে রেখেছি, শেষ করুন" onPress={() => router.back()} style={{ marginTop: 10 }} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
