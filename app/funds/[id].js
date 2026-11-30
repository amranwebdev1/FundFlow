import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDownUp, Archive, ArchiveRestore, Pencil, Search, Trash2, Wallet } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import Button from '../../src/components/Button';
import Chip from '../../src/components/Chip';
import ExportButton from '../../src/components/ExportButton';
import TransactionRow from '../../src/components/TransactionRow';
import { archiveFund, deleteEmptyFund, getFund, restoreFund } from '../../src/services/fundService';
import { getFundLedger } from '../../src/services/ledgerService';
import { fundCategoryLabel } from '../../src/constants/fundCategories';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

const TYPE_FILTERS = [
  { value: null, label: 'সব' },
  { value: 'deposit', label: 'ডিপোজিট' },
  { value: 'expense', label: 'খরচ' },
  { value: 'loan_disbursement', label: 'ঋণ প্রদান' },
  { value: 'loan_repayment', label: 'ঋণ ফেরত' },
  { value: 'transfer', label: 'ট্রান্সফার' },
];

function Stat({ label, value, color }) {
  const { colors } = useApp();
  return (
    <View style={{ width: '48%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}>
      <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.bold, fontSize: 16, color: color || colors.text, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

export default function FundDetail() {
  const { colors, fmt } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const fundId = String(id);

  const [fund, setFund] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState('desc');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(null);

  const load = useCallback(async () => {
    try {
      const [f, ledger] = await Promise.all([getFund(fundId), getFundLedger(fundId, { order: 'asc' })]);
      setFund(f);
      setRows(ledger);
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fundId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (typeFilter) {
        if (typeFilter === 'transfer' ? !r.type.startsWith('transfer') : r.type !== typeFilter) return false;
      }
      if (q) {
        const hay = [r.description, r.notes, r.person_name, r.id].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (order === 'desc') list = [...list].reverse();
    return list;
  }, [rows, search, typeFilter, order]);

  async function toggleArchive() {
    const archiving = fund.status === 'active';
    const ok = await confirm(
      archiving ? 'ফান্ড আর্কাইভ করবেন?' : 'ফান্ড সক্রিয় করবেন?',
      archiving
        ? 'আর্কাইভ করলে এই ফান্ডে নতুন লেনদেন করা যাবে না। ইতিহাস ও ব্যালেন্স অক্ষুণ্ণ থাকবে।'
        : 'ফান্ডটি আবার সক্রিয় হবে।',
      archiving ? 'আর্কাইভ' : 'সক্রিয় করুন'
    );
    if (!ok) return;
    setBusy(true);
    try {
      if (archiving) await archiveFund(fundId);
      else await restoreFund(fundId);
      toast(archiving ? 'ফান্ড আর্কাইভ হয়েছে।' : 'ফান্ড সক্রিয় হয়েছে।');
      await load();
    } catch (e) {
      toast(e.message || 'ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm('ফান্ড মুছবেন?', 'শুধু কোনো লেনদেন নেই এমন ফান্ডই মোছা যায়। এটি আর ফেরানো যাবে না।', 'মুছুন', true);
    if (!ok) return;
    setBusy(true);
    try {
      await deleteEmptyFund(fundId);
      toast('ফান্ড মোছা হয়েছে।');
      router.back();
    } catch (e) {
      toast(e.message || 'মোছা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="ফান্ড" />
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!fund) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="ফান্ড" />
        <EmptyState icon={Wallet} title="ফান্ড পাওয়া যায়নি" message="এটি মুছে ফেলা হয়ে থাকতে পারে।" />
      </SafeAreaView>
    );
  }

  const header = (
    <View style={{ paddingBottom: 8 }}>
      <View style={{ backgroundColor: fund.color || colors.primary, borderRadius: 18, padding: 16, marginBottom: 12 }}>
        <Text style={{ fontFamily: F.regular, color: '#ffffffcc', fontSize: 13 }}>
          {fundCategoryLabel(fund.category)}{fund.status === 'archived' ? ' • আর্কাইভড' : ''}
        </Text>
        <Text style={{ fontFamily: F.bold, color: '#fff', fontSize: 30, marginTop: 4 }}>{fmt(fund.balance)}</Text>
        <Text style={{ fontFamily: F.regular, color: '#ffffffcc', fontSize: 12, marginTop: 2 }}>বর্তমান ব্যালেন্স</Text>
        {fund.description ? (
          <Text style={{ fontFamily: F.regular, color: '#fff', fontSize: 13, marginTop: 8 }}>{fund.description}</Text>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Stat label="প্রারম্ভিক ব্যালেন্স" value={fmt(fund.opening_balance)} />
        <Stat label="মোট ডিপোজিট" value={fmt(fund.total_deposits)} color={colors.income} />
        <Stat label="মোট খরচ" value={fmt(fund.total_expenses)} color={colors.expense} />
        <Stat label="মোট ঋণ প্রদান" value={fmt(fund.total_loans)} color={colors.loan} />
        <Stat label="মোট ঋণ ফেরত" value={fmt(fund.total_repayments)} color={colors.repayment} />
        <Stat label="বকেয়া ঋণ" value={fmt(fund.outstanding)} color={colors.outstanding} />
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginVertical: 8 }}>
        <Button
          title="সম্পাদনা"
          variant="outline"
          icon={Pencil}
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/funds/form', params: { id: fundId } })}
        />
        <Button
          title={fund.status === 'active' ? 'আর্কাইভ' : 'সক্রিয় করুন'}
          variant="outline"
          icon={fund.status === 'active' ? Archive : ArchiveRestore}
          style={{ flex: 1 }}
          disabled={busy}
          onPress={toggleArchive}
        />
      </View>
      {rows.length === 1 ? (
        <Button title="ফান্ড মুছুন" variant="danger" icon={Trash2} disabled={busy} onPress={remove} style={{ marginBottom: 8 }} />
      ) : null}

      <ExportButton dataset="fund_ledger" opts={{ fundId }} label="ডাউনলোড / শেয়ার" />
      <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginTop: 12, marginBottom: 8 }}>লেজার</Text>
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
          borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 10, marginBottom: 10,
        }}
      >
        <Search size={18} color={colors.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="বিবরণ, ব্যক্তি বা আইডি খুঁজুন"
          placeholderTextColor={colors.textMuted}
          style={{ flex: 1, fontFamily: F.regular, color: colors.text, paddingVertical: 10, paddingHorizontal: 8 }}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        {TYPE_FILTERS.map((t) => (
          <Chip key={String(t.value)} label={t.label} active={typeFilter === t.value} onPress={() => setTypeFilter(t.value)} />
        ))}
        <Chip
          label={order === 'desc' ? 'নতুন আগে' : 'পুরনো আগে'}
          active={false}
          onPress={() => setOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
        />
      </ScrollView>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={fund.name} />
      <FlatList
        data={visible}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        ListHeaderComponent={header}
        refreshing={refreshing}
        onRefresh={() => { setRefreshing(true); load(); }}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            icon={ArrowDownUp}
            title="কোনো এন্ট্রি নেই"
            message={search || typeFilter ? 'ফিল্টার বদলে দেখুন।' : 'এই ফান্ডে এখনো কোনো লেনদেন হয়নি।'}
          />
        }
        renderItem={({ item }) => <TransactionRow item={item} showBalance onPress={item.id === "opening" ? undefined : () => router.push(`/transactions/${item.id}`)} />}
      />
    </SafeAreaView>
  );
}
