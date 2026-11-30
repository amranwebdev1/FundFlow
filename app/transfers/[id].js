import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ban, ArrowRightLeft } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import Button from '../../src/components/Button';
import TextField from '../../src/components/TextField';
import { getTransfer, reverseTransfer } from '../../src/services/transferService';
import { formatDateTime } from '../../src/utils/date';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

function Row({ label, value, onPress }) {
  const { colors } = useApp();
  if (value == null || value === '') return null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}
    >
      <Text style={{ width: 110, fontFamily: F.regular, color: colors.textMuted, fontSize: 13 }}>{label}</Text>
      <Text style={{ flex: 1, fontFamily: F.semi, color: onPress ? colors.primary : colors.text, fontSize: 14 }}>{value}</Text>
    </Pressable>
  );
}

function auditText(a) {
  const n = a.new_value ? JSON.parse(a.new_value) : null;
  if (a.action === 'create') return 'ট্রান্সফার সম্পন্ন হয়েছে';
  if (a.action === 'reverse') return `বাতিল করা হয়েছে${n?.reason ? ` — কারণ: ${n.reason}` : ''}`;
  return a.action;
}

export default function TransferDetail() {
  const { colors, fmt, settings } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const trfId = String(id);
  const nums = settings.numerals;

  const [t, setT] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try {
      setT(await getTransfer(trfId));
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [trfId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function reverse() {
    const ok = await confirm(
      'ট্রান্সফার বাতিল করবেন?',
      'দুটি ফান্ডেরই এন্ট্রি বাতিল হবে। টাকা আগের ফান্ডে ফিরে যাবে। ইতিহাস থেকে যাবে।',
      'বাতিল করুন',
      true
    );
    if (!ok) return;
    setBusy(true);
    try {
      await reverseTransfer(trfId, reason);
      toast('ট্রান্সফার বাতিল হয়েছে।');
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
        <ScreenHeader title="ট্রান্সফার" />
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!t) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="ট্রান্সফার" />
        <EmptyState icon={ArrowRightLeft} title="ট্রান্সফার পাওয়া যায়নি" message="এটি আর বিদ্যমান নেই।" />
      </SafeAreaView>
    );
  }

  const reversed = t.status === 'reversed';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="ট্রান্সফারের বিস্তারিত" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 16 }}>
          <Text style={{ fontFamily: F.semi, color: colors.textMuted }}>ফান্ড ট্রান্সফার{reversed ? '  (বাতিল)' : ''}</Text>
          <Text
            style={{
              fontFamily: F.bold, fontSize: 30, marginTop: 4,
              color: reversed ? colors.textMuted : colors.primary,
              textDecorationLine: reversed ? 'line-through' : 'none',
            }}
          >
            {fmt(t.amount)}
          </Text>
          <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 6 }}>
            {t.from_name} → {t.to_name}
          </Text>
        </View>

        <Row label="উৎস ফান্ড" value={t.from_name} onPress={() => router.push(`/funds/${t.from_fund_id}`)} />
        <Row label="গন্তব্য ফান্ড" value={t.to_name} onPress={() => router.push(`/funds/${t.to_fund_id}`)} />
        <Row label="তারিখ" value={formatDateTime(t.occurred_at, nums)} />
        <Row label="নোট" value={t.note} />
        <Row label="ট্রান্সফার আইডি" value={t.id} />
        <Row label="প্রদান এন্ট্রি" value={t.out_tx_id ? 'লেনদেন দেখুন' : null} onPress={() => router.push(`/transactions/${t.out_tx_id}`)} />
        <Row label="প্রাপ্তি এন্ট্রি" value={t.in_tx_id ? 'লেনদেন দেখুন' : null} onPress={() => router.push(`/transactions/${t.in_tx_id}`)} />

        {!reversed ? (
          <View style={{ marginTop: 20 }}>
            <TextField label="বাতিলের কারণ (ঐচ্ছিক)" value={reason} onChangeText={setReason} maxLength={300} />
            <Button title="ট্রান্সফার বাতিল করুন" variant="danger" icon={Ban} onPress={reverse} loading={busy} />
          </View>
        ) : null}

        <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginTop: 24, marginBottom: 8 }}>পরিবর্তনের ইতিহাস</Text>
        {t.audit.map((a) => (
          <View key={a.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 }}>
            <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>{formatDateTime(a.created_at, nums)}</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, marginTop: 2 }}>{auditText(a)}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
