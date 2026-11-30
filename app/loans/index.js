import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Banknote, Plus, Search } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import Chip from '../../src/components/Chip';
import SelectField from '../../src/components/SelectField';
import LoanCard from '../../src/components/LoanCard';
import StatTile from '../../src/components/StatTile';
import { listLoans } from '../../src/services/loanService';
import { listFunds } from '../../src/services/fundService';
import { LOAN_STATUS_LABELS } from '../../src/constants/loanStatus';
import { toBnDigits } from '../../src/utils/money';

const STATUS_FILTERS = [
  { value: null, label: 'সব' },
  ...Object.entries(LOAN_STATUS_LABELS).map(([value, label]) => ({ value, label })),
];

export default function LoanList() {
  const { colors, fmt, settings } = useApp();
  const router = useRouter();
  const [loans, setLoans] = useState([]);
  const [funds, setFunds] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(null);
  const [fundId, setFundId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [l, f] = await Promise.all([
        listLoans({ search, status, fundId }),
        listFunds({ status: 'all' }),
      ]);
      setLoans(l);
      setFunds(f);
    } catch (e) {
      setError(e.message || 'ঋণের তালিকা লোড করা যায়নি।');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, status, fundId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const live = loans.filter((l) => l.display_status !== 'cancelled');
  const outstanding = live.reduce((s, l) => s + l.remaining, 0);
  const overdue = loans.filter((l) => l.display_status === 'overdue').length;
  const filtering = search.trim() !== '' || status || fundId;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="ঋণ ব্যবস্থাপনা"
        right={
          <Pressable
            onPress={() => router.push('/loans/form')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 }}
          >
            <Plus size={16} color="#fff" />
            <Text style={{ fontFamily: F.semi, color: '#fff', fontSize: 13 }}>নতুন ঋণ</Text>
          </Pressable>
        }
      />
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <StatTile label="বকেয়া (এই তালিকায়)" value={fmt(outstanding)} color={colors.outstanding} />
          <StatTile
            label="মেয়াদোত্তীর্ণ ঋণ"
            value={`${settings.numerals === 'bn' ? toBnDigits(overdue) : overdue}টি`}
            color={overdue ? colors.expense : colors.text}
          />
        </View>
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
            placeholder="ঋণগ্রহীতার নাম খুঁজুন"
            placeholderTextColor={colors.textMuted}
            style={{ flex: 1, fontFamily: F.regular, color: colors.text, paddingVertical: 10, paddingHorizontal: 8 }}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          {STATUS_FILTERS.map((s) => (
            <Chip key={String(s.value)} label={s.label} active={status === s.value} onPress={() => setStatus(s.value)} />
          ))}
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
        <EmptyState icon={Banknote} title="সমস্যা হয়েছে" message={error} />
      ) : (
        <FlatList
          data={loans}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); load(); }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              icon={Banknote}
              title={filtering ? 'কিছু পাওয়া যায়নি' : 'কোনো ঋণ নেই'}
              message={filtering ? 'ফিল্টার বা সার্চ বদলে দেখুন।' : 'উপরের "নতুন ঋণ" বাটনে চেপে প্রথম ঋণ দিন।'}
            />
          }
          renderItem={({ item }) => <LoanCard loan={item} onPress={() => router.push(`/loans/${item.id}`)} />}
        />
      )}
    </SafeAreaView>
  );
}
