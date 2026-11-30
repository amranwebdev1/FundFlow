import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ban, Banknote } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import Button from '../../src/components/Button';
import TextField from '../../src/components/TextField';
import StatTile from '../../src/components/StatTile';
import { cancelLoan, getLoan } from '../../src/services/loanService';
import { reverseRepayment } from '../../src/services/repaymentService';
import { loanStatusColor, loanStatusLabel } from '../../src/constants/loanStatus';
import { paymentMethodLabel } from '../../src/constants/paymentMethods';
import { formatDate, formatDateTime } from '../../src/utils/date';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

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

function auditText(a) {
  const n = a.new_value ? JSON.parse(a.new_value) : null;
  if (a.action === 'create') return 'ঋণ প্রদান করা হয়েছে';
  if (a.action === 'cancel') return `ঋণ বাতিল করা হয়েছে${n?.reason ? ` — কারণ: ${n.reason}` : ''}`;
  return a.action;
}

export default function LoanDetail() {
  const { colors, fmt, settings } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const loanId = String(id);
  const nums = settings.numerals;

  const [loan, setLoan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      setLoan(await getLoan(loanId));
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function cancel() {
    const ok = await confirm(
      'ঋণ বাতিল করবেন?',
      'বাতিল করলে ঋণের টাকা ফান্ডে ফেরত যাবে এবং বকেয়া থেকে বাদ যাবে। ইতিহাস থেকে যাবে।',
      'ঋণ বাতিল',
      true
    );
    if (!ok) return;
    setBusy(true);
    try {
      await cancelLoan(loanId, reason);
      toast('ঋণ বাতিল হয়েছে।');
      setReason('');
      await load();
    } catch (e) {
      toast(e.message || 'বাতিল করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  async function reverseRep(rep) {
    const ok = await confirm(
      'কিস্তি বাতিল করবেন?',
      `${fmt(rep.amount)} এর এই কিস্তি বাতিল হলে বকেয়া আবার বাড়বে এবং ফান্ডের ব্যালেন্স কমবে। ইতিহাস থেকে যাবে।`,
      'কিস্তি বাতিল',
      true
    );
    if (!ok) return;
    setBusy(true);
    try {
      await reverseRepayment(rep.id, '');
      toast('কিস্তি বাতিল হয়েছে।');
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
        <ScreenHeader title="ঋণ" />
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!loan) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="ঋণ" />
        <EmptyState icon={Banknote} title="ঋণ পাওয়া যায়নি" message="এটি আর বিদ্যমান নেই।" />
      </SafeAreaView>
    );
  }

  const statusColor = loanStatusColor(loan.display_status, colors);
  const cancelled = loan.status === 'cancelled';
  const paidOff = !cancelled && loan.remaining <= 0;
  const canRepay = !cancelled && loan.remaining > 0;
  const canCancel = !cancelled && loan.repaid === 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="ঋণের বিস্তারিত" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable onPress={() => router.push(`/people/${loan.person_id}`)} style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text }}>{loan.person_name}</Text>
            </Pressable>
            <View style={{ backgroundColor: statusColor, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Text style={{ fontFamily: F.semi, fontSize: 12, color: '#fff' }}>{loanStatusLabel(loan.display_status)}</Text>
            </View>
          </View>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 10 }}>বকেয়া</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 28, color: paidOff ? colors.income : colors.outstanding }}>{fmt(loan.remaining)}</Text>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <StatTile label="মূলধন" value={fmt(loan.principal)} color={colors.loan} />
          <StatTile label="ফেরত পেয়েছি" value={fmt(loan.repaid)} color={colors.repayment} />
        </View>

        {canRepay ? (
          <Button
            title="কিস্তি আদায় করুন"
            icon={Banknote}
            onPress={() => router.push({ pathname: '/loans/repay', params: { loanId } })}
            style={{ marginBottom: 12 }}
          />
        ) : null}
        {paidOff ? (
          <Text style={{ fontFamily: F.semi, color: colors.income, marginBottom: 12 }}>
            এই ঋণ সম্পূর্ণ ফেরত হয়েছে। বকেয়া শূন্য।
          </Text>
        ) : null}

        <Row label="ফান্ড" value={loan.fund_name} />
        <Row label="ঋণের তারিখ" value={formatDate(loan.loan_date, nums)} />
        <Row label="মেয়াদ" value={loan.due_date ? formatDate(loan.due_date, nums) : null} />
        <Row label="বিবরণ" value={loan.description} />
        <Row label="নোট" value={loan.notes} />
        <Row label="ঋণ আইডি" value={loan.id} />

        {loan.disbursement_tx_id ? (
          <Pressable onPress={() => router.push(`/transactions/${loan.disbursement_tx_id}`)} style={{ marginTop: 10 }}>
            <Text style={{ fontFamily: F.semi, color: colors.primary }}>সংশ্লিষ্ট ফান্ড লেনদেন দেখুন</Text>
          </Pressable>
        ) : null}

        <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginTop: 24, marginBottom: 8 }}>কিস্তির ইতিহাস</Text>
        {loan.repayments.length === 0 ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>এখনো কোনো কিস্তি আদায় হয়নি।</Text>
        ) : (
          loan.repayments.map((r) => {
            const rev = r.status === 'reversed';
            return (
              <View
                key={r.id}
                style={{
                  backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12,
                  padding: 10, marginBottom: 8, opacity: rev ? 0.6 : 1,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>
                    {formatDateTime(r.paid_at, nums)}{rev ? ' • বাতিল' : ''}
                  </Text>
                  <Text
                    style={{
                      fontFamily: F.bold, color: rev ? colors.textMuted : colors.repayment,
                      textDecorationLine: rev ? 'line-through' : 'none',
                    }}
                  >
                    {fmt(r.amount)}
                  </Text>
                </View>
                {r.payment_method ? (
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{paymentMethodLabel(r.payment_method)}</Text>
                ) : null}
                {r.notes ? <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 2 }}>{r.notes}</Text> : null}
                <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
                  {r.tx_id ? (
                    <Pressable onPress={() => router.push(`/transactions/${r.tx_id}`)}>
                      <Text style={{ fontFamily: F.semi, fontSize: 12, color: colors.primary }}>ফান্ড লেনদেন</Text>
                    </Pressable>
                  ) : null}
                  {!rev ? (
                    <Pressable onPress={() => reverseRep(r)} disabled={busy}>
                      <Text style={{ fontFamily: F.semi, fontSize: 12, color: colors.expense }}>কিস্তি বাতিল</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })
        )}

        {canCancel ? (
          <View style={{ marginTop: 20 }}>
            <TextField label="ঋণ বাতিলের কারণ (ঐচ্ছিক)" value={reason} onChangeText={setReason} maxLength={300} />
            <Button title="ঋণ বাতিল করুন" variant="danger" icon={Ban} onPress={cancel} loading={busy} />
          </View>
        ) : null}
        {!cancelled && !canCancel ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted, marginTop: 16 }}>
            কিস্তি আদায় হয়েছে, তাই ঋণ বাতিল করা যাবে না। আগে কিস্তিগুলো বাতিল করুন।
          </Text>
        ) : null}

        <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginTop: 24, marginBottom: 8 }}>পরিবর্তনের ইতিহাস</Text>
        {loan.audit.map((a) => (
          <View key={a.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>{formatDateTime(a.created_at, nums)}</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 2 }}>{auditText(a)}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
