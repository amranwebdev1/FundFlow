import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus, Search, Users } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import EmptyState from '../../src/components/EmptyState';
import PersonCard from '../../src/components/PersonCard';
import Chip from '../../src/components/Chip';
import { listPeople } from '../../src/services/peopleService';

const STATUS = [
  { value: 'active', label: 'সক্রিয়' },
  { value: 'archived', label: 'আর্কাইভড' },
  { value: 'all', label: 'সব' },
];

export default function People() {
  const { colors } = useApp();
  const router = useRouter();
  const [people, setPeople] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setPeople(await listPeople({ search, status }));
    } catch (e) {
      setError(e.message || 'তালিকা লোড করা যায়নি।');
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
        <Text style={{ fontFamily: F.bold, fontSize: 24, color: colors.text }}>মানুষ</Text>
        <Pressable
          onPress={() => router.push('/people/form')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 }}
        >
          <Plus size={18} color="#fff" />
          <Text style={{ fontFamily: F.semi, color: '#fff' }}>নতুন ব্যক্তি</Text>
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
            placeholder="নাম, মোবাইল বা হোয়াটসঅ্যাপ নম্বর"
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
        <EmptyState icon={Users} title="সমস্যা হয়েছে" message={error} />
      ) : (
        <FlatList
          data={people}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 130 }}
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); load(); }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <EmptyState
              icon={Users}
              title={filtering ? 'কিছু পাওয়া যায়নি' : 'কেউ যোগ করা হয়নি'}
              message={filtering ? 'অন্য নাম বা নম্বরে খুঁজুন।' : 'উপরের "নতুন ব্যক্তি" বাটনে চেপে প্রথম ব্যক্তি যোগ করুন।'}
            />
          }
          renderItem={({ item }) => <PersonCard person={item} onPress={() => router.push(`/people/${item.id}`)} />}
        />
      )}
    </SafeAreaView>
  );
}
