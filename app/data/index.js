import React, { useCallback, useState } from 'react';
import { Alert, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { useLock } from '../../src/context/LockContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import Button from '../../src/components/Button';
import PinConfirmModal from '../../src/components/PinConfirmModal';
import { getCurrentCounts } from '../../src/services/backupService';
import { clearAllData } from '../../src/services/dataService';
import { shareCsv } from '../../src/services/exportService';
import { toBnDigits } from '../../src/utils/money';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

const LABELS = [
  ['funds', 'ফান্ড'], ['people', 'ব্যক্তি'], ['transactions', 'লেনদেন'],
  ['loans', 'ঋণ'], ['repayments', 'কিস্তি'], ['transfers', 'ট্রান্সফার'],
];

export default function DataScreen() {
  const { colors, settings, reload } = useApp();
  const { sec } = useLock();
  const router = useRouter();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));

  const [counts, setCounts] = useState(null);
  const [typing, setTyping] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [pinAsk, setPinAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setCounts(await getCurrentCounts());
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function begin() {
    const c = await getCurrentCounts();
    const lines = LABELS.map(([k, l]) => `${l}: ${num(c[k])}`).join('\n');
    const ok = await confirm(
      'সব ডেটা মুছবেন?',
      `এগুলো মুছে যাবে:\n${lines}\n\nসেটিংস, পিন লক ও আগের ব্যাকআপগুলো থাকবে। মোছার আগে স্বয়ংক্রিয় ব্যাকআপ তৈরি হবে।`,
      'এগিয়ে যান',
      true
    );
    if (!ok) return;
    setPhrase('');
    setTyping(true);
  }

  function afterPhrase() {
    setTyping(false);
    if (sec?.pinEnabled) setPinAsk(true);
    else finalStep();
  }

  async function finalStep() {
    setPinAsk(false);
    const ok = await confirm(
      'শেষবারের মতো নিশ্চিত করুন',
      'এখনই সব আর্থিক ডেটা মুছে যাবে। এর আগের সুরক্ষা ব্যাকআপ ছাড়া ফেরানোর উপায় থাকবে না।',
      'সব মুছে ফেলুন',
      true
    );
    if (!ok) return;
    setBusy(true);
    try {
      const { safety } = await clearAllData();
      await reload();
      await load();
      Alert.alert(
        'সব ডেটা মুছে গেছে',
        'মোছার আগের ডেটা একটি সুরক্ষা ব্যাকআপে রাখা আছে। সেটি ফোনের বাইরে শেয়ার করে রাখুন। ভুল হয়ে থাকলে ব্যাকআপ ও রিস্টোর পেজ থেকে ফেরানো যাবে।',
        [
          { text: 'ব্যাকআপ শেয়ার করুন', onPress: () => shareCsv({ uri: safety.uri, filename: safety.filename, mime: 'application/json' }).catch((e) => toast(e.message)) },
          { text: 'ড্যাশবোর্ডে যান', onPress: () => router.replace('/') },
        ]
      );
    } catch (e) {
      Alert.alert('মোছা হয়নি', `${e.message || 'অজানা ত্রুটি'}\n\nআপনার ডেটা অপরিবর্তিত আছে।`);
    } finally {
      setBusy(false);
    }
  }

  const okPhrase = phrase.trim() === 'মুছুন' || phrase.trim().toUpperCase() === 'DELETE';
  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="ডেটা ব্যবস্থাপনা" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={card}>
          <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 8 }}>আপনার ডেটা</Text>
          {counts ? LABELS.map(([k, l]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
              <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>{l}</Text>
              <Text style={{ fontFamily: F.semi, color: colors.text }}>{num(counts[k])}</Text>
            </View>
          )) : null}
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 10 }}>
            সব ডেটা শুধু এই ফোনে, ইন্টারনেট ছাড়াই সংরক্ষিত।
          </Text>
        </View>

        <Button title="হিসাব যাচাই করুন" variant="outline" onPress={() => router.push('/data/check')} style={{ marginBottom: 10 }} />
        <Button title="ব্যাকআপ ও রিস্টোর" variant="outline" onPress={() => router.push('/backup')} style={{ marginBottom: 10 }} />
        <Button title="CSV, PDF ও ছবি এক্সপোর্ট" variant="outline" onPress={() => router.push('/export')} style={{ marginBottom: 24 }} />

        <View style={{ ...card, borderColor: colors.expense, borderWidth: 2 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.expense }}>বিপদজনক অংশ</Text>
          <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 6, marginBottom: 12 }}>
            সব ফান্ড, ব্যক্তি, লেনদেন, ঋণ, কিস্তি, ট্রান্সফার ও নিজের বানানো ক্যাটেগরি মুছে ফেলবে। কয়েক ধাপে নিশ্চিত করতে হয়, এবং মোছার আগে স্বয়ংক্রিয় ব্যাকআপ তৈরি হয়।
          </Text>
          <Button title="সব ডেটা মুছুন" variant="danger" icon={Trash2} onPress={begin} loading={busy} />
        </View>
      </ScrollView>

      <Modal visible={typing} transparent animationType="fade" onRequestClose={() => setTyping(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 18, padding: 16 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 17, color: colors.expense }}>নিশ্চিত করতে লিখুন</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 8, marginBottom: 12 }}>
              নিচের ঘরে ঠিক এই শব্দটি লিখুন: <Text style={{ fontFamily: F.bold }}>মুছুন</Text>  (অথবা DELETE)
            </Text>
            <TextInput
              value={phrase}
              onChangeText={setPhrase}
              autoCorrect={false}
              autoFocus
              style={{ fontFamily: F.regular, fontSize: 16, color: colors.text, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Button title="বাতিল" variant="outline" style={{ flex: 1 }} onPress={() => setTyping(false)} />
              <Button title="এগিয়ে যান" variant="danger" style={{ flex: 1 }} disabled={!okPhrase} onPress={afterPhrase} />
            </View>
          </View>
        </View>
      </Modal>

      <PinConfirmModal
        visible={pinAsk}
        title="সব ডেটা মুছতে পিন দিন"
        onCancel={() => setPinAsk(false)}
        onSuccess={finalStep}
      />
    </SafeAreaView>
  );
}
