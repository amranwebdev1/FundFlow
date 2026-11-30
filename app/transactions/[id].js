import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeftRight, Ban, Pencil } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import Button from '../../src/components/Button';
import ReceiptGallery from '../../src/components/ReceiptGallery';
import TextField from '../../src/components/TextField';
import { getTransaction, reverseTransaction } from '../../src/services/transactionService';
import { typeColor, typeLabel } from '../../src/constants/typeLabels';
import { paymentMethodLabel } from '../../src/constants/paymentMethods';
import { formatDateTime } from '../../src/utils/date';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

const FIELD = {
  amount: 'পরিমাণ', description: 'বিবরণ', notes: 'নোট', person_id: 'ব্যক্তি',
  category_id: 'ক্যাটেগরি', payment_method: 'পদ্ধতি', occurred_at: 'তারিখ',
};

function Row({ label, value }) {
  const { colors } = useApp();
  if (value == null || value === '') return null;
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text style={{ width: 110, fontFamily: F.regular, color: colors.textMuted, fontSize: 13 }}>{label}</Text>
      <Text style={{ flex: 1, fontFamily: F.semi, color: colors.text, fontSize: 14 }}>{value}</Text>
    </View>
  );
}

function auditText(a, fmt, numerals) {
  const o = a.old_value ? JSON.parse(a.old_value) : null;
  const n = a.new_value ? JSON.parse(a.new_value) : null;
  if (a.action === 'create') return 'লেনদেন তৈরি হয়েছে';
  if (a.action === 'reverse') return `বাতিল করা হয়েছে${n?.reason ? ` — কারণ: ${n.reason}` : ''}`;
  if (a.action === 'update') {
    const parts = [];
    for (const k of Object.keys(FIELD)) {
      if (o?.[k] === n?.[k]) continue;
      if (k === 'amount') parts.push(`পরিমাণ: ${fmt(o[k])} → ${fmt(n[k])}`);
      else if (k === 'person_id' || k === 'category_id') parts.push(`${FIELD[k]} পরিবর্তিত`);
      else if (k === 'occurred_at') parts.push(`তারিখ: ${formatDateTime(o[k], numerals)} → ${formatDateTime(n[k], numerals)}`);
      else parts.push(`${FIELD[k]}: ${o?.[k] || '—'} → ${n?.[k] || '—'}`);
    }
    return parts.length ? parts.join('\n') : 'কোনো পরিবর্তন নেই';
  }
  return a.action;
}

export default function TransactionDetail() {
  const { colors, fmt, settings } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const txId = String(id);

  const [tx, setTx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      setTx(await getTransaction(txId));
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [txId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function reverse() {
    const ok = await confirm(
      'লেনদেন বাতিল করবেন?',
      'বাতিল করলে এটি ফান্ডের ব্যালেন্সে আর ধরা হবে না। ইতিহাস থেকে যাবে, মুছবে না।',
      'বাতিল করুন',
      true
    );
    if (!ok) return;
    setBusy(true);
    try {
      await reverseTransaction(txId, reason);
      toast('লেনদেন বাতিল হয়েছে।');
      setReason('');
      await load();
    } catch (e) {
      toast(e.message || 'বাতিল করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="লেনদেন" />
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!tx) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="লেনদেন" />
        <EmptyState icon={ArrowLeftRight} title="লেনদেন পাওয়া যায়নি" message="এটি আর বিদ্যমান নেই।" />
      </SafeAreaView>
    );
  }

  const reversed = tx.status === 'reversed';
  const manual = (tx.type === 'deposit' || tx.type === 'expense') && !tx.reference_id && !tx.transfer_id;
  const credit = tx.direction === 'credit';
  const nums = settings.numerals;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="লেনদেনের বিস্তারিত" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <Text style={{ fontFamily: F.semi, color: typeColor(tx.type, colors) }}>
            {typeLabel(tx.type)}{reversed ? '  (বাতিল)' : ''}
          </Text>
          <Text
            style={{
              fontFamily: F.bold, fontSize: 30, marginTop: 4,
              color: reversed ? colors.textMuted : credit ? colors.income : colors.expense,
              textDecorationLine: reversed ? 'line-through' : 'none',
            }}
          >
            {credit ? '+' : '−'}{fmt(tx.amount)}
          </Text>
        </View>

        <Row label="ফান্ড" value={tx.fund_name} />
        <Row label="ব্যক্তি" value={tx.person_name} />
        <Row label="ক্যাটেগরি" value={tx.category_name_bn} />
        <Row label="তারিখ" value={formatDateTime(tx.occurred_at, nums)} />
        <Row label="পেমেন্ট পদ্ধতি" value={paymentMethodLabel(tx.payment_method)} />
        <Row label="বিবরণ" value={tx.description} />
        <Row label="নোট" value={tx.notes} />
        <Row label="আইডি" value={tx.id} />
        {tx.transfer_id ? (
          <Pressable onPress={() => router.push(`/transfers/${tx.transfer_id}`)} style={{ paddingVertical: 10 }}>
            <Text style={{ fontFamily: F.semi, color: colors.primary }}>ট্রান্সফারের বিস্তারিত দেখুন</Text>
          </Pressable>
        ) : null}
        <Row label="তৈরি" value={formatDateTime(tx.created_at, nums)} />
        <Row label="সর্বশেষ আপডেট" value={formatDateTime(tx.updated_at, nums)} />
        {tx.type === 'expense' ? <ReceiptGallery transactionId={txId} /> : null}

        {!reversed && manual ? (
          <View style={{ marginTop: 16 }}>
            <Button
              title="সম্পাদনা"
              variant="outline"
              icon={Pencil}
              onPress={() => router.push({ pathname: '/transactions/form', params: { id: txId } })}
              style={{ marginBottom: 12 }}
            />
            <TextField label="বাতিলের কারণ (ঐচ্ছিক)" value={reason} onChangeText={setReason} maxLength={300} />
            <Button title="লেনদেন বাতিল করুন" variant="danger" icon={Ban} onPress={reverse} loading={busy} />
          </View>
        ) : null}
        {!reversed && !manual ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted, marginTop: 16 }}>
            এই লেনদেন ঋণ বা ট্রান্সফারের সাথে যুক্ত, তাই এখান থেকে পরিবর্তন করা যাবে না।
          </Text>
        ) : null}

        <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginTop: 24, marginBottom: 8 }}>
          পরিবর্তনের ইতিহাস
        </Text>
        {tx.audit.length === 0 ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>কোনো ইতিহাস নেই।</Text>
        ) : (
          tx.audit.map((a) => (
            <View key={a.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 }}>
              <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>
                {formatDateTime(a.created_at, nums)}
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 2 }}>
                {auditText(a, fmt, nums)}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
