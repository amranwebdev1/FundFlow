import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import TextField from '../../src/components/TextField';
import SelectField from '../../src/components/SelectField';
import Button from '../../src/components/Button';
import Chip from '../../src/components/Chip';
import { PAYMENT_METHODS } from '../../src/constants/paymentMethods';
import { getLoan } from '../../src/services/loanService';
import { recordRepayment } from '../../src/services/repaymentService';
import { paisaToInput, parseToPaisa, toEnDigits } from '../../src/utils/money';
import { isValidDateStr, todayStr } from '../../src/utils/date';
import { toast } from '../../src/utils/toast';

export default function RepayForm() {
  const { colors, fmt } = useApp();
  const router = useRouter();
  const { loanId } = useLocalSearchParams();

  const [loan, setLoan] = useState(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [method, setMethod] = useState(null);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const l = await getLoan(String(loanId));
        if (!l || l.status === 'cancelled' || l.remaining <= 0) {
          toast('এই ঋণে কিস্তি নেওয়া যাবে না।');
          router.back();
          return;
        }
        setLoan(l);
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
        router.back();
      } finally {
        setLoading(false);
      }
    })();
  }, [loanId, router]);

  async function submit() {
    const next = {};
    const paisa = parseToPaisa(amount);
    if (paisa === null) next.amount = 'সঠিক টাকার পরিমাণ দিন (সর্বোচ্চ ২ দশমিক ঘর)।';
    else if (paisa <= 0) next.amount = 'পরিমাণ শূন্যের বেশি হতে হবে।';
    else if (paisa > loan.remaining) next.amount = `কিস্তি বকেয়ার (${fmt(loan.remaining)}) চেয়ে বেশি হতে পারবে না।`;
    const dateEn = toEnDigits(date.trim());
    if (!isValidDateStr(dateEn)) next.date = 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।';
    else if (dateEn > todayStr()) next.date = 'ভবিষ্যতের তারিখ দেওয়া যাবে না।';
    else if (dateEn < loan.loan_date) next.date = 'তারিখ ঋণের তারিখের আগে হতে পারে না।';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await recordRepayment({ loanId: loan.id, amount: paisa, paidDate: dateEn, paymentMethod: method, notes });
      toast('কিস্তি সংরক্ষিত হয়েছে।');
      router.back();
    } catch (e) {
      const map = { EXCEEDS: 'amount', INVALID_AMOUNT: 'amount', ALREADY_PAID: 'amount', DATE: 'date' };
      if (map[e.code]) setErrors({ [map[e.code]]: e.message });
      else toast(e.message || 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="কিস্তি আদায়" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {loading || !loan ? null : (
            <>
              <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 16 }}>
                <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text }}>{loan.person_name}</Text>
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                  ফান্ড: {loan.fund_name} • মূলধন: {fmt(loan.principal)}
                </Text>
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 10 }}>বর্তমান বকেয়া</Text>
                <Text style={{ fontFamily: F.bold, fontSize: 24, color: colors.outstanding }}>{fmt(loan.remaining)}</Text>
              </View>

              <TextField
                label="কিস্তির পরিমাণ (৳) *"
                value={amount}
                onChangeText={setAmount}
                placeholder="০"
                keyboardType="decimal-pad"
                error={errors.amount}
              />
              <View style={{ flexDirection: 'row', marginTop: -6, marginBottom: 14 }}>
                <Chip label="পুরো বকেয়া" active={false} onPress={() => setAmount(paisaToInput(loan.remaining))} />
              </View>

              <TextField
                label="কিস্তির তারিখ (YYYY-MM-DD) *"
                value={date}
                onChangeText={setDate}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
                error={errors.date}
              />
              <SelectField
                label="পেমেন্ট পদ্ধতি"
                value={method}
                options={PAYMENT_METHODS}
                onChange={setMethod}
                allowClear
                clearLabel="উল্লেখ নেই"
                placeholder="ঐচ্ছিক"
              />
              <TextField label="নোট" value={notes} onChangeText={setNotes} placeholder="ঐচ্ছিক" multiline maxLength={1000} />

              <Button title="কিস্তি আদায় করুন" onPress={submit} loading={saving} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
