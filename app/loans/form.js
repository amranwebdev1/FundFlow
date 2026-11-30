import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Wallet } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import TextField from '../../src/components/TextField';
import SelectField from '../../src/components/SelectField';
import QuickAdd from '../../src/components/QuickAdd';
import Button from '../../src/components/Button';
import EmptyState from '../../src/components/EmptyState';
import { PAYMENT_METHODS } from '../../src/constants/paymentMethods';
import { listFunds } from '../../src/services/fundService';
import { createPerson, listPeople } from '../../src/services/peopleService';
import { createLoan } from '../../src/services/loanService';
import { parseToPaisa, toEnDigits } from '../../src/utils/money';
import { isValidDateStr, todayStr } from '../../src/utils/date';
import { toast } from '../../src/utils/toast';

export default function LoanForm() {
  const { colors, fmt, settings } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams();

  const [personId, setPersonId] = useState(params.personId ? String(params.personId) : null);
  const [fundId, setFundId] = useState(params.fundId ? String(params.fundId) : null);
  const [amount, setAmount] = useState('');
  const [loanDate, setLoanDate] = useState(todayStr());
  const [dueDate, setDueDate] = useState('');
  const [method, setMethod] = useState(null);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');

  const [funds, setFunds] = useState([]);
  const [people, setPeople] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [f, p] = await Promise.all([listFunds({ status: 'active' }), listPeople({ status: 'active' })]);
        setFunds(f);
        setPeople(p);
        const def = settings.default_fund && f.some((x) => x.id === settings.default_fund) ? settings.default_fund : f.length === 1 ? f[0].id : null;
        if (!params.fundId && def) setFundId(def);
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fund = funds.find((f) => f.id === fundId);

  async function submit() {
    const next = {};
    if (!personId) next.person = 'ঋণগ্রহীতা নির্বাচন করুন।';
    if (!fundId) next.fund = 'ফান্ড নির্বাচন করুন।';
    const paisa = parseToPaisa(amount);
    if (paisa === null) next.amount = 'সঠিক টাকার পরিমাণ দিন (সর্বোচ্চ ২ দশমিক ঘর)।';
    else if (paisa <= 0) next.amount = 'পরিমাণ শূন্যের বেশি হতে হবে।';
    const loanEn = toEnDigits(loanDate.trim());
    if (!isValidDateStr(loanEn)) next.loanDate = 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।';
    const dueEn = toEnDigits(dueDate.trim());
    if (dueEn) {
      if (!isValidDateStr(dueEn)) next.dueDate = 'তারিখ YYYY-MM-DD ফরম্যাটে দিন।';
      else if (isValidDateStr(loanEn) && dueEn < loanEn) next.dueDate = 'মেয়াদ ঋণের তারিখের আগে হতে পারে না।';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const id = await createLoan({
        personId, fundId, amount: paisa, loanDate: loanEn, dueDate: dueEn || null,
        paymentMethod: method, description, notes,
      });
      toast('ঋণ প্রদান সংরক্ষিত হয়েছে।');
      router.replace(`/loans/${id}`);
    } catch (e) {
      const map = { OVERDRAFT: 'amount', INVALID_AMOUNT: 'amount', DATE: 'loanDate', DUE_DATE: 'dueDate' };
      if (map[e.code]) setErrors({ [map[e.code]]: e.message });
      else toast(e.message || 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  if (!loading && funds.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="নতুন ঋণ" />
        <EmptyState icon={Wallet} title="আগে একটি ফান্ড দরকার" message="ঋণ দিতে হলে প্রথমে একটি সক্রিয় ফান্ড তৈরি করুন।" />
        <Button title="ফান্ড তৈরি করুন" onPress={() => router.replace('/funds/form')} style={{ marginHorizontal: 16 }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="নতুন ঋণ" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {loading ? null : (
            <>
              <SelectField
                label="ঋণগ্রহীতা *"
                value={personId}
                options={people.map((p) => ({ value: p.id, label: p.full_name }))}
                onChange={setPersonId}
                error={errors.person}
                footer={(close) => (
                  <QuickAdd
                    placeholder="নতুন ব্যক্তির নাম"
                    onAdd={async (name) => {
                      const newId = await createPerson({ fullName: name });
                      setPeople(await listPeople({ status: 'active' }));
                      setPersonId(newId);
                      close();
                    }}
                  />
                )}
              />

              <SelectField
                label="যে ফান্ড থেকে দেওয়া হবে *"
                value={fundId}
                options={funds.map((f) => ({ value: f.id, label: f.name }))}
                onChange={setFundId}
                error={errors.fund}
              />
              {fund ? (
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: -8, marginBottom: 14 }}>
                  ফান্ডের বর্তমান ব্যালেন্স: {fmt(fund.balance)}
                </Text>
              ) : null}

              <TextField
                label="ঋণের পরিমাণ (৳) *"
                value={amount}
                onChangeText={setAmount}
                placeholder="০"
                keyboardType="decimal-pad"
                error={errors.amount}
              />
              <TextField
                label="ঋণের তারিখ (YYYY-MM-DD) *"
                value={loanDate}
                onChangeText={setLoanDate}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
                error={errors.loanDate}
              />
              <TextField
                label="ফেরতের মেয়াদ (YYYY-MM-DD)"
                value={dueDate}
                onChangeText={setDueDate}
                placeholder="ঐচ্ছিক"
                keyboardType="numbers-and-punctuation"
                maxLength={10}
                error={errors.dueDate}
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
              <TextField label="বিবরণ" value={description} onChangeText={setDescription} placeholder="ঐচ্ছিক" maxLength={200} />
              <TextField label="নোট" value={notes} onChangeText={setNotes} placeholder="ঐচ্ছিক" multiline maxLength={1000} />

              <Button title="ঋণ প্রদান করুন" onPress={submit} loading={saving} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
