import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRightLeft } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import TextField from '../../src/components/TextField';
import SelectField from '../../src/components/SelectField';
import Button from '../../src/components/Button';
import EmptyState from '../../src/components/EmptyState';
import { listFunds } from '../../src/services/fundService';
import { createTransfer } from '../../src/services/transferService';
import { parseToPaisa, toEnDigits } from '../../src/utils/money';
import { isValidDateStr, todayStr } from '../../src/utils/date';
import { toast } from '../../src/utils/toast';

export default function TransferForm() {
  const { colors, fmt } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams();

  const [funds, setFunds] = useState([]);
  const [fromId, setFromId] = useState(params.fromFundId ? String(params.fromFundId) : null);
  const [toId, setToId] = useState(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setFunds(await listFunds({ status: 'active' }));
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const from = funds.find((f) => f.id === fromId);
  const to = funds.find((f) => f.id === toId);
  const paisa = parseToPaisa(amount);
  const showPreview = from && to && paisa !== null && paisa > 0;

  async function submit() {
    const next = {};
    if (!fromId) next.from = 'উৎস ফান্ড নির্বাচন করুন।';
    if (!toId) next.to = 'গন্তব্য ফান্ড নির্বাচন করুন।';
    if (fromId && toId && fromId === toId) next.to = 'উৎস ও গন্তব্য ফান্ড আলাদা হতে হবে।';
    if (paisa === null) next.amount = 'সঠিক টাকার পরিমাণ দিন (সর্বোচ্চ ২ দশমিক ঘর)।';
    else if (paisa <= 0) next.amount = 'পরিমাণ শূন্যের বেশি হতে হবে।';
    const dateEn = toEnDigits(date.trim());
    if (!isValidDateStr(dateEn)) next.date = 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।';
    else if (dateEn > todayStr()) next.date = 'ভবিষ্যতের তারিখ দেওয়া যাবে না।';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await createTransfer({ fromFundId: fromId, toFundId: toId, amount: paisa, date: dateEn, note });
      toast('ট্রান্সফার সম্পন্ন হয়েছে।');
      router.back();
    } catch (e) {
      const map = { OVERDRAFT: 'amount', INVALID_AMOUNT: 'amount', SAME_FUND: 'to', DATE: 'date' };
      if (map[e.code]) setErrors({ [map[e.code]]: e.message });
      else toast(e.message || 'ট্রান্সফার করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  if (!loading && funds.length < 2) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="নতুন ট্রান্সফার" />
        <EmptyState icon={ArrowRightLeft} title="কমপক্ষে ২টি সক্রিয় ফান্ড দরকার" message="ট্রান্সফার করতে দুটি আলাদা সক্রিয় ফান্ড থাকতে হয়।" />
        <Button title="ফান্ড তৈরি করুন" onPress={() => router.replace('/funds/form')} style={{ marginHorizontal: 16 }} />
      </SafeAreaView>
    );
  }

  const options = funds.map((f) => ({ value: f.id, label: `${f.name} (${fmt(f.balance)})` }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="নতুন ট্রান্সফার" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {loading ? null : (
            <>
              <SelectField label="যে ফান্ড থেকে *" value={fromId} options={options} onChange={setFromId} error={errors.from} />
              <SelectField
                label="যে ফান্ডে *"
                value={toId}
                options={options.filter((o) => o.value !== fromId)}
                onChange={setToId}
                error={errors.to}
              />
              <TextField
                label="পরিমাণ (৳) *"
                value={amount}
                onChangeText={setAmount}
                placeholder="০"
                keyboardType="decimal-pad"
                error={errors.amount}
              />

              {showPreview ? (
                <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 14 }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.text, marginBottom: 6 }}>ট্রান্সফারের পর ব্যালেন্স</Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text }}>
                    {from.name}: {fmt(from.balance)} → <Text style={{ fontFamily: F.bold, color: from.balance - paisa < 0 ? colors.expense : colors.text }}>{fmt(from.balance - paisa)}</Text>
                  </Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 2 }}>
                    {to.name}: {fmt(to.balance)} → <Text style={{ fontFamily: F.bold }}>{fmt(to.balance + paisa)}</Text>
                  </Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 6 }}>
                    মোট ব্যালেন্স অপরিবর্তিত থাকবে। এটি আয় বা খরচ হিসেবে গণ্য হবে না।
                  </Text>
                </View>
              ) : null}

              <TextField
                label="তারিখ (YYYY-MM-DD) *"
                value={date}
                onChangeText={setDate}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
                error={errors.date}
              />
              <TextField label="নোট" value={note} onChangeText={setNote} placeholder="ঐচ্ছিক" multiline maxLength={500} />

              <Button title="ট্রান্সফার করুন" onPress={submit} loading={saving} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
