import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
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
import Chip from '../../src/components/Chip';
import ReceiptPicker from '../../src/components/ReceiptPicker';
import { addReceipt } from '../../src/services/attachmentService';
import EmptyState from '../../src/components/EmptyState';
import { PAYMENT_METHODS } from '../../src/constants/paymentMethods';
import { listFunds } from '../../src/services/fundService';
import { listPeople, createPerson } from '../../src/services/peopleService';
import { listCategories, addCategory } from '../../src/services/categoryService';
import { createDeposit, createExpense, getTransaction, updateTransaction } from '../../src/services/transactionService';
import { paisaToInput, parseToPaisa, toEnDigits } from '../../src/utils/money';
import { dateStrToIso, isValidDateStr, todayStr } from '../../src/utils/date';
import { toast } from '../../src/utils/toast';

export default function TransactionForm() {
  const { colors, settings } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams();
  const id = params.id ? String(params.id) : null;
  const editing = Boolean(id);

  const [type, setType] = useState(params.type === 'expense' ? 'expense' : 'deposit');
  const [fundId, setFundId] = useState(params.fundId ? String(params.fundId) : null);
  const [personId, setPersonId] = useState(null);
  const [categoryId, setCategoryId] = useState(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [method, setMethod] = useState(null);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');

  const [funds, setFunds] = useState([]);
  const [people, setPeople] = useState([]);
  const [categories, setCategories] = useState([]);
  const [original, setOriginal] = useState(null);
  const [pending, setPending] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [f, p, c] = await Promise.all([
          listFunds({ status: 'active' }),
          listPeople({ status: 'active' }),
          listCategories(),
        ]);
        setFunds(f);
        setPeople(p);
        setCategories(c);

        if (editing) {
          const tx = await getTransaction(id);
          const manual = tx && (tx.type === 'deposit' || tx.type === 'expense') && !tx.reference_id && !tx.transfer_id;
          if (!tx || tx.status !== 'active' || !manual) {
            toast('এই লেনদেন সম্পাদনা করা যাবে না।');
            router.back();
            return;
          }
          setOriginal(tx);
          setType(tx.type);
          setFundId(tx.fund_id);
          setPersonId(tx.person_id);
          setCategoryId(tx.category_id);
          setAmount(paisaToInput(tx.amount));
          setDate(tx.occurred_at.slice(0, 10));
          setMethod(tx.payment_method);
          setDescription(tx.description || '');
          setNotes(tx.notes || '');
        } else {
          const def = settings.default_fund && f.some((x) => x.id === settings.default_fund) ? settings.default_fund : f.length === 1 ? f[0].id : null;
          if (!params.fundId && def) setFundId(def);
        }
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit() {
    const next = {};
    if (!fundId) next.fund = 'ফান্ড নির্বাচন করুন।';
    const paisa = parseToPaisa(amount);
    if (paisa === null) next.amount = 'সঠিক টাকার পরিমাণ দিন (সর্বোচ্চ ২ দশমিক ঘর)।';
    else if (paisa <= 0) next.amount = 'পরিমাণ শূন্যের বেশি হতে হবে।';
    if (type === 'expense' && !categoryId) next.category = 'ক্যাটেগরি নির্বাচন করুন।';
    const dateEn = toEnDigits(date.trim());
    if (!isValidDateStr(dateEn)) next.date = 'তারিখ YYYY-MM-DD ফরম্যাটে দিন (যেমন 2026-11-28)।';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const occurredAt =
        editing && original.occurred_at.slice(0, 10) === dateEn ? original.occurred_at : dateStrToIso(dateEn);
      const base = {
        amount: paisa, personId, paymentMethod: method, description, notes, occurredAt,
      };
      let txId = id;
      if (editing) {
        await updateTransaction(id, { ...base, categoryId });
      } else if (type === 'deposit') {
        txId = await createDeposit({ ...base, fundId });
      } else {
        txId = await createExpense({ ...base, fundId, categoryId });
      }
      if (type === 'expense' && pending.length) {
        try {
          for (const p of pending) await addReceipt(txId, p.uri, p.mime);
        } catch (e) {
          toast('খরচ সংরক্ষিত হয়েছে, কিন্তু রশিদের ছবি সংরক্ষণ করা যায়নি।');
        }
      }
      toast(editing ? 'লেনদেন আপডেট হয়েছে।' : 'লেনদেন সংরক্ষিত হয়েছে।');
      router.back();
    } catch (e) {
      if (e.code === 'OVERDRAFT' || e.code === 'INVALID_AMOUNT') setErrors({ amount: e.message });
      else toast(e.message || 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  if (!loading && !editing && funds.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="নতুন লেনদেন" />
        <EmptyState icon={Wallet} title="আগে একটি ফান্ড দরকার" message="লেনদেন করতে হলে প্রথমে একটি ফান্ড তৈরি করুন।" />
        <View style={{ paddingHorizontal: 16 }}>
          <Button title="ফান্ড তৈরি করুন" onPress={() => router.replace('/funds/form')} />
        </View>
      </SafeAreaView>
    );
  }

  const isExpense = type === 'expense';
  const title = editing ? 'লেনদেন সম্পাদনা' : isExpense ? 'নতুন খরচ' : 'নতুন ডিপোজিট';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={title} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {loading ? null : (
            <>
              {!editing ? (
                <View style={{ flexDirection: 'row', marginBottom: 14 }}>
                  <Chip label="ডিপোজিট (জমা)" active={type === 'deposit'} onPress={() => setType('deposit')} />
                  <Chip label="খরচ" active={type === 'expense'} onPress={() => setType('expense')} />
                </View>
              ) : null}

              {editing ? (
                <View style={{ marginBottom: 14 }}>
                  <Text style={{ fontFamily: F.semi, color: colors.text, marginBottom: 6, fontSize: 14 }}>ফান্ড</Text>
                  <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>
                    {original?.fund_name} (ফান্ড বদলানো যায় না। ভুল হলে বাতিল করে নতুন এন্ট্রি দিন।)
                  </Text>
                </View>
              ) : (
                <SelectField
                  label="ফান্ড *"
                  value={fundId}
                  options={funds.map((f) => ({ value: f.id, label: f.name }))}
                  onChange={setFundId}
                  error={errors.fund}
                />
              )}

              <TextField
                label="পরিমাণ (৳) *"
                value={amount}
                onChangeText={setAmount}
                placeholder="০"
                keyboardType="decimal-pad"
                error={errors.amount}
              />

              {isExpense ? (
                <SelectField
                  label="ক্যাটেগরি *"
                  value={categoryId}
                  options={categories.map((c) => ({ value: c.id, label: c.name_bn }))}
                  onChange={setCategoryId}
                  error={errors.category}
                  footer={(close) => (
                    <QuickAdd
                      placeholder="নতুন ক্যাটেগরির নাম"
                      onAdd={async (name) => {
                        const newId = await addCategory(name);
                        setCategories(await listCategories());
                        setCategoryId(newId);
                        close();
                      }}
                    />
                  )}
                />
              ) : null}

              <SelectField
                label={isExpense ? 'যিনি খরচ করেছেন' : 'জমাদাতা'}
                value={personId}
                options={people.map((p) => ({ value: p.id, label: p.full_name }))}
                onChange={setPersonId}
                allowClear
                clearLabel="কেউ নয়"
                placeholder={isExpense ? 'ঐচ্ছিক' : 'ঐচ্ছিক (যেমন অন্য আয়ের ক্ষেত্রে ফাঁকা রাখুন)'}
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

              <TextField
                label="তারিখ (YYYY-MM-DD) *"
                value={date}
                onChangeText={setDate}
                placeholder="2026-11-28"
                keyboardType="numbers-and-punctuation"
                error={errors.date}
                maxLength={10}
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

              {type === 'expense' ? (
                <ReceiptPicker transactionId={editing ? id : null} pending={pending} onPendingChange={setPending} />
              ) : null}
              <Button title={editing ? 'আপডেট করুন' : 'সংরক্ষণ করুন'} onPress={submit} loading={saving} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
