import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowRight, ArrowRightLeft, Plus } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import SelectField from '../../src/components/SelectField';
import { listTransfers } from '../../src/services/transferService';
import { listFunds } from '../../src/services/fundService';
import { formatDateTime } from '../../src/utils/date';

function TransferCard({ item, onPress }) {
  const { colors, fmt, settings } = useApp();
  const reversed = item.status === 'reversed';
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14,
        padding: 12, marginBottom: 8, opacity: reversed ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: F.bold, fontSize: 14, color: colors.text }}>{item.from_name}</Text>
        <ArrowRight size={16} color={colors.textMuted} style={{ marginHorizontal: 6 }} />
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: F.bold, fontSize: 14, color: colors.text }}>{item.to_name}</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>
          {formatDateTime(item.occurred_at, settings.numerals)}{reversed ? ' • বাতিল' : ''}
        </Text>
        <Text
          style={{
            fontFamily: F.bold, fontSize: 15, color: reversed ? colors.textMuted : colors.primary,
            textDecorationLine: reversed ? 'line-through' : 'none',
          }}
        >
          {fmt(item.amount)}
        </Text>
      </View>
      {item.note ? (
        <Text numberOfLines={1} style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 4 }}>{item.note}</Text>
      ) : null}
    </Pressable>
  );
}

export default function TransferList() {
  const { colors } = useApp();
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [funds, setFunds] = useState([]);
  const [fundId, setFundId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [t, f] = await Promise.all([listTransfers({ fundId }), listFunds({ status: 'all' })]);
      setItems(t);
      setFunds(f);
    } catch (e) {
      setError(e.message || 'তালিকা লোড করা যায়নি।');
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="ফান্ড ট্রান্সফার"
        right={
          <Pressable
            onPress={() => router.push('/transfers/form')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 }}
          >
            <Plus size={16} color="#fff" />
            <Text style={{ fontFamily: F.semi, color: '#fff', fontSize: 13 }}>নতুন</Text>
          </Pressable>
        }
      />
      <View style={{ paddingHorizontal: 16 }}>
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
        <EmptyState icon={ArrowRightLeft} title="সমস্যা হয়েছে" message={error} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); load(); }}
          ListEmptyComponent={
            <EmptyState
              icon={ArrowRightLeft}
              title={fundId ? 'এই ফান্ডে কোনো ট্রান্সফার নেই' : 'কোনো ট্রান্সফার নেই'}
              message={'উপরের "নতুন" বাটনে চেপে এক ফান্ড থেকে আরেক ফান্ডে টাকা সরান।'}
            />
          }
          renderItem={({ item }) => <TransferCard item={item} onPress={() => router.push(`/transfers/${item.id}`)} />}
        />
      )}
    </SafeAreaView>
  );
}
