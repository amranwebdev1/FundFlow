import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowLeftRight, Search } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import EmptyState from '../../src/components/EmptyState';
import Chip from '../../src/components/Chip';
import ExportButton from '../../src/components/ExportButton';
import SelectField from '../../src/components/SelectField';
import TransactionRow from '../../src/components/TransactionRow';
import { listTransactions } from '../../src/services/transactionService';
import { listFunds } from '../../src/services/fundService';
import { getRange } from '../../src/utils/date';

const PAGE = 30;

const TYPES = [
  { value: null, label: 'সব' },
  { value: 'deposit', label: 'ডিপোজিট' },
  { value: 'expense', label: 'খরচ' },
  { value: 'loan_disbursement', label: 'ঋণ প্রদান' },
  { value: 'loan_repayment', label: 'ঋণ ফেরত' },
];

const PERIODS = [
  { value: null, label: 'সব সময়' },
  { value: 'today', label: 'আজ' },
  { value: 'week', label: 'এই সপ্তাহ' },
  { value: 'month', label: 'এই মাস' },
  { value: 'year', label: 'এই বছর' },
];

export default function Transactions() {
  const { colors } = useApp();
  const router = useRouter();

  const [items, setItems] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [funds, setFunds] = useState([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState(null);
  const [fundId, setFundId] = useState(null);
  const [period, setPeriod] = useState(null);
  const [order, setOrder] = useState('desc');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const buildFilters = useCallback(() => {
    const f = { type, fundId, search, order };
    if (period) {
      const r = getRange(period);
      f.from = r.from;
      f.to = r.to;
    }
    return f;
  }, [type, fundId, search, order, period]);

  const reload = useCallback(async () => {
    try {
      setError(null);
      const [rows, fundRows] = await Promise.all([
        listTransactions({ ...buildFilters(), limit: PAGE, offset: 0 }),
        listFunds({ status: 'all' }),
      ]);
      setItems(rows);
      setHasMore(rows.length === PAGE);
      setFunds(fundRows);
    } catch (e) {
      setError(e.message || 'লেনদেন লোড করা যায়নি।');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [buildFilters]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  async function loadMore() {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const rows = await listTransactions({ ...buildFilters(), limit: PAGE, offset: items.length });
      setItems((prev) => [...prev, ...rows]);
      setHasMore(rows.length === PAGE);
    } catch (e) {
      setError(e.message || 'আরও লোড করা যায়নি।');
    } finally {
      setLoadingMore(false);
    }
  }

  const filtering = search.trim() !== '' || type || fundId || period;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 16 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 24, color: colors.text, padding: 16, paddingBottom: 8 }}>লেনদেন</Text>
        <ExportButton compact dataset="transactions" label="ডাউনলোড" opts={{ type, fundId, search, ...(period ? getRange(period) : {}) }} />
      </View>

      <View style={{ paddingHorizontal: 16 }}>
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
          {TYPES.map((t) => (
            <Chip key={String(t.value)} label={t.label} active={type === t.value} onPress={() => setType(t.value)} />
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          {PERIODS.map((p) => (
            <Chip key={String(p.value)} label={p.label} active={period === p.value} onPress={() => setPeriod(p.value)} />
          ))}
          <Chip
            label={order === 'desc' ? 'নতুন আগে' : 'পুরনো আগে'}
            active={false}
            onPress={() => setOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
          />
        </ScrollView>

        <SelectField
          value={fundId}
          options={funds.map((f) => ({ value: f.id, label: f.name }))}
          onChange={setFundId}
          allowClear
          clearLabel="সব ফান্ড"
          placeholder="সব ফান্ড"
        />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : error ? (
        <EmptyState icon={ArrowLeftRight} title="সমস্যা হয়েছে" message={error} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 130 }}
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); reload(); }}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="handled"
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ marginVertical: 12 }} color={colors.primary} /> : null}
          ListEmptyComponent={
            <EmptyState
              icon={ArrowLeftRight}
              title={filtering ? 'কিছু পাওয়া যায়নি' : 'কোনো লেনদেন নেই'}
              message={filtering ? 'ফিল্টার বা সার্চ বদলে দেখুন।' : 'নিচের (+) বাটনে চেপে প্রথম লেনদেন যোগ করুন।'}
            />
          }
          renderItem={({ item }) => (
            <TransactionRow item={item} showFund onPress={() => router.push(`/transactions/${item.id}`)} />
          )}
        />
      )}
    </SafeAreaView>
  );
}
