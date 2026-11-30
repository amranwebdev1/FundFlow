import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus, Search, Wallet } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import EmptyState from '../../src/components/EmptyState';
import FundCard from '../../src/components/FundCard';
import Chip from '../../src/components/Chip';
import { listFunds } from '../../src/services/fundService';

const STATUS = [
  { value: 'active', label: 'সক্রিয়' },
  { value: 'archived', label: 'আর্কাইভড' },
  { value: 'all', label: 'সব' },
];

export default function Funds() {
  const { colors } = useApp();
  const router = useRouter();
  const [funds, setFunds] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setFunds(await listFunds({ search, status }));
    } catch (e) {
      setError(e.message || 'ফান্ড লোড করা যায়নি।');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, status]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const filtering = search.trim() !== '' || status !== 'active';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingBottom: 8 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 24, color: colors.text }}>ফান্ড</Text>
        <Pressable
          onPress={() => router.push('/funds/form')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 }}
        >
          <Plus size={18} color="#fff" />
          <Text style={{ fontFamily: F.semi, color: '#fff' }}>নতুন ফান্ড</Text>
        </Pressable>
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
            placeholder="ফান্ডের নাম খুঁজুন"
            placeholderTextColor={colors.textMuted}
            style={{ flex: 1, fontFamily: F.regular, color: colors.text, paddingVertical: 10, paddingHorizontal: 8 }}
          />
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 12 }}>
          {STATUS.map((s) => (
            <Chip key={s.value} label={s.label} active={status === s.value} onPress={() => setStatus(s.value)} />
          ))}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : error ? (
        <EmptyState icon={Wallet} title="সমস্যা হয়েছে" message={error} />
      ) : (
        <FlatList
          data={funds}
          keyExtractor={(f) => f.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); load(); }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              icon={Wallet}
              title={filtering ? 'কিছু পাওয়া যায়নি' : 'কোনো ফান্ড নেই'}
              message={filtering ? 'অন্য নামে বা ফিল্টারে খুঁজুন।' : 'উপরের "নতুন ফান্ড" বাটনে চেপে প্রথম ফান্ড তৈরি করুন।'}
            />
          }
          renderItem={({ item }) => (
            <FundCard fund={item} onPress={() => router.push(`/funds/${item.id}`)} />
          )}
        />
      )}
    </SafeAreaView>
  );
}
