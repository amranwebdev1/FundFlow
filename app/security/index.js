import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Lock, ShieldCheck, ShieldOff } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { useLock } from '../../src/context/LockContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import ChoiceRow from '../../src/components/ChoiceRow';
import Button from '../../src/components/Button';
import { authenticateBiometric, biometricStatus, setBiometricEnabled, setLockDelay } from '../../src/services/securityService';
import { toast } from '../../src/utils/toast';

export default function SecurityScreen() {
  const { colors } = useApp();
  const router = useRouter();
  const { sec, refresh, lockNow, setAuthBusy } = useLock();
  const [bio, setBio] = useState({ available: false });

  useFocusEffect(
    useCallback(() => {
      refresh();
      biometricStatus().then(setBio);
    }, [refresh])
  );

  async function toggleBio(v) {
    try {
      if (v === '1') {
        setAuthBusy(true);
        const ok = await authenticateBiometric('বায়োমেট্রিক চালু করতে যাচাই করুন');
        setTimeout(() => setAuthBusy(false), 800);
        if (!ok) return toast('যাচাই হয়নি, বায়োমেট্রিক চালু হয়নি।');
      }
      await setBiometricEnabled(v === '1');
      await refresh();
      return toast(v === '1' ? 'বায়োমেট্রিক চালু হয়েছে।' : 'বায়োমেট্রিক বন্ধ হয়েছে।');
    } catch (e) {
      return toast(e.message || 'পরিবর্তন করা যায়নি।');
    }
  }

  async function changeDelay(v) {
    try {
      await setLockDelay(Number(v));
      await refresh();
    } catch (e) {
      toast(e.message || 'পরিবর্তন করা যায়নি।');
    }
  }

  const goto = (mode) => router.push({ pathname: '/security/pin', params: { mode } });
  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="নিরাপত্তা ও লক" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={card}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {sec.pinEnabled ? <ShieldCheck size={28} color={colors.income} /> : <ShieldOff size={28} color={colors.textMuted} />}
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text }}>
                পিন লক {sec.pinEnabled ? 'চালু আছে' : 'বন্ধ আছে'}
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>
                {sec.pinEnabled ? 'অ্যাপ খুলতে পিন লাগবে।' : 'চালু করলে অ্যাপ খুলতে পিন লাগবে।'}
              </Text>
            </View>
          </View>
          {!sec.pinEnabled ? (
            <Button title="পিন লক চালু করুন" icon={Lock} onPress={() => goto('setup')} style={{ marginTop: 14 }} />
          ) : null}
        </View>

        {sec.pinEnabled ? (
          <>
            <View style={{ ...card, paddingBottom: 0 }}>
              <ChoiceRow
                label="অটো-লক"
                hint="অ্যাপ ছেড়ে গিয়ে এত সময় পরে ফিরলে আবার লক হবে।"
                value={String(sec.delaySec)}
                onChange={changeDelay}
                options={[
                  { value: '0', label: 'তৎক্ষণাৎ' },
                  { value: '30', label: '৩০ সেকেন্ড' },
                  { value: '60', label: '১ মিনিট' },
                  { value: '300', label: '৫ মিনিট' },
                ]}
              />
              <ChoiceRow
                label="বায়োমেট্রিক (আঙুলের ছাপ বা ফোনের যাচাই)"
                hint={bio.available ? 'চালু থাকলে পিনের বদলে ছাপ দিয়ে খোলা যাবে। পিন সবসময় বিকল্প থাকবে।' : 'এই ফোনে বায়োমেট্রিক সেট করা নেই বা সমর্থিত নয়। ফোনের সেটিংসে আঙুলের ছাপ যোগ করুন।'}
                value={sec.bioEnabled ? '1' : '0'}
                onChange={(v) => (bio.available ? toggleBio(v) : toast('এই ফোনে বায়োমেট্রিক পাওয়া যায়নি।'))}
                options={[
                  { value: '0', label: 'বন্ধ' },
                  { value: '1', label: 'চালু' },
                ]}
              />
            </View>

            <Button title="এখনই লক করুন" icon={Lock} onPress={lockNow} style={{ marginBottom: 10 }} />
            <Button title="পিন বদলান" variant="outline" onPress={() => goto('change')} style={{ marginBottom: 10 }} />
            <Button title="নতুন রিকভারি কোড তৈরি করুন" variant="outline" onPress={() => goto('recovery')} style={{ marginBottom: 10 }} />
            <Button title="পিন লক বন্ধ করুন" variant="danger" onPress={() => goto('disable')} />
          </>
        ) : null}

        <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 18 }}>
          পিন ও রিকভারি কোড হ্যাশ করে ফোনের নিরাপদ স্টোরেজে থাকে, ব্যাকআপ ফাইলে যায় না। এটি সাধারণ ব্যবহারকারীর হাত থেকে রক্ষার লক, বেশি নিরাপত্তার জন্য ৬ অঙ্কের পিন ও ফোনের স্ক্রিন লক রাখুন।
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
