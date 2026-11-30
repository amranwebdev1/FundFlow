import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Archive, ArchiveRestore, ArrowDownUp, Banknote, Pencil, Search, Trash2, Users } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import EmptyState from '../../src/components/EmptyState';
import Button from '../../src/components/Button';
import Chip from '../../src/components/Chip';
import ExportButton from '../../src/components/ExportButton';
import ContactRow from '../../src/components/ContactRow';
import StatTile from '../../src/components/StatTile';
import LoanCard from '../../src/components/LoanCard';
import PersonLedgerRow from '../../src/components/PersonLedgerRow';
import { archivePerson, deleteUnusedPerson, getPerson, restorePerson } from '../../src/services/peopleService';
import {
  getPersonFundBreakdown, getPersonLedger, getPersonLoans, getPersonSummary,
} from '../../src/services/personLedgerService';
import { formatDate } from '../../src/utils/date';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

const TYPE_FILTERS = [
  { value: null, label: 'সব' },
  { value: 'deposit', label: 'জমা' },
  { value: 'loan_disbursement', label: 'ঋণ' },
  { value: 'loan_repayment', label: 'ফেরত' },
];

function Info({ label, value }) {
  const { colors } = useApp();
  if (!value) return null;
  return (
    <View style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function SectionTitle({ children }) {
  const { colors } = useApp();
  return (
    <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text, marginTop: 22, marginBottom: 10 }}>
      {children}
    </Text>
  );
}

export default function PersonDetail() {
  const { colors, fmt, settings } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const personId = String(id);

  const [person, setPerson] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loans, setLoans] = useState([]);
  const [breakdown, setBreakdown] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState('desc');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState(null);

  const load = useCallback(async () => {
    try {
      const [p, s, l, b, ledger] = await Promise.all([
        getPerson(personId),
        getPersonSummary(personId),
        getPersonLoans(personId),
        getPersonFundBreakdown(personId),
        getPersonLedger(personId, { order: 'asc' }),
      ]);
      setPerson(p);
      setSummary(s);
      setLoans(l);
      setBreakdown(b);
      setRows(ledger);
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [personId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (typeFilter && r.type !== typeFilter) return false;
      if (q) {
        const hay = [r.description, r.fund_name, r.id].filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (order === 'desc') list = [...list].reverse();
    return list;
  }, [rows, search, typeFilter, order]);

  async function toggleArchive() {
    const archiving = person.status === 'active';
    const warn = archiving && person.outstanding > 0
      ? `\n\nসতর্কতা: এই ব্যক্তির কাছে ${fmt(person.outstanding)} বকেয়া আছে। আর্কাইভ করলেও বকেয়া হিসাবে থাকবে।`
      : '';
    const ok = await confirm(
      archiving ? 'ব্যক্তিকে আর্কাইভ করবেন?' : 'ব্যক্তিকে সক্রিয় করবেন?',
      archiving
        ? `আর্কাইভ করলে নতুন লেনদেনের তালিকায় এই নাম আর আসবে না। ইতিহাস অক্ষুণ্ণ থাকবে।${warn}`
        : 'ব্যক্তিটি আবার সক্রিয় হবে।',
      archiving ? 'আর্কাইভ' : 'সক্রিয় করুন'
    );
    if (!ok) return;
    setBusy(true);
    try {
      if (archiving) await archivePerson(personId);
      else await restorePerson(personId);
      toast(archiving ? 'আর্কাইভ হয়েছে।' : 'সক্রিয় হয়েছে।');
      await load();
    } catch (e) {
      toast(e.message || 'ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm('ব্যক্তিকে মুছবেন?', 'এটি আর ফেরানো যাবে না।', 'মুছুন', true);
    if (!ok) return;
    setBusy(true);
    try {
      await deleteUnusedPerson(personId);
      toast('মোছা হয়েছে।');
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
        <ScreenHeader title="ব্যক্তি" />
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!person) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="ব্যক্তি" />
        <EmptyState icon={Users} title="ব্যক্তি পাওয়া যায়নি" message="এটি মুছে ফেলা হয়ে থাকতে পারে।" />
      </SafeAreaView>
    );
  }

  const header = (
    <View>
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 30, color: '#fff' }}>
            {person.full_name.trim().charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text style={{ fontFamily: F.bold, fontSize: 20, color: colors.text, marginTop: 8 }}>{person.full_name}</Text>
        {person.status === 'archived' ? (
          <Text style={{ fontFamily: F.semi, fontSize: 12, color: colors.textMuted }}>আর্কাইভড</Text>
        ) : null}
      </View>

      <ContactRow label="মোবাইল নম্বর" value={person.phone} kind="phone" />
      <ContactRow label="হোয়াটসঅ্যাপ নম্বর" value={person.whatsapp} kind="whatsapp" />
      {!person.phone && !person.whatsapp ? (
        <Text style={{ fontFamily: F.regular, color: colors.textMuted, marginBottom: 10 }}>
          কোনো নম্বর সংরক্ষিত নেই। সম্পাদনা করে যোগ করুন।
        </Text>
      ) : null}

      <Info label="ইমেইল" value={person.email} />
      <Info label="ঠিকানা" value={person.address} />
      <Info label="নোট" value={person.notes} />
      <Info label="যোগ করা হয়েছে" value={formatDate(person.created_at, settings.numerals)} />

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
        <Button
          title="সম্পাদনা"
          variant="outline"
          icon={Pencil}
          style={{ flex: 1 }}
          onPress={() => router.push({ pathname: '/people/form', params: { id: personId } })}
        />
        <Button
          title={person.status === 'active' ? 'আর্কাইভ' : 'সক্রিয় করুন'}
          variant="outline"
          icon={person.status === 'active' ? Archive : ArchiveRestore}
          style={{ flex: 1 }}
          disabled={busy}
          onPress={toggleArchive}
        />
      </View>
      {person.status === "active" ? (
        <Button title="ঋণ দিন" icon={Banknote} onPress={() => router.push({ pathname: "/loans/form", params: { personId } })} style={{ marginTop: 10 }} />
      ) : null}
      {person.usage === 0 ? (
        <Button title="ব্যক্তিকে মুছুন" variant="danger" icon={Trash2} disabled={busy} onPress={remove} style={{ marginTop: 10 }} />
      ) : null}

      <SectionTitle>আর্থিক সারাংশ</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <StatTile label="মোট জমা (ফান্ডে)" value={fmt(summary.deposited)} color={colors.income} />
        <StatTile label="মোট ঋণ নিয়েছেন" value={fmt(summary.borrowed)} color={colors.loan} />
        <StatTile label="মোট ফেরত দিয়েছেন" value={fmt(summary.repaid)} color={colors.repayment} />
        <StatTile label="বকেয়া ঋণ" value={fmt(summary.outstanding)} color={colors.outstanding} />
      </View>

      <SectionTitle>ঋণসমূহ (ফান্ড অনুযায়ী আলাদা)</SectionTitle>
      {loans.length === 0 ? (
        <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>এই ব্যক্তি কোনো ঋণ নেননি।</Text>
      ) : (
        loans.map((l) => <LoanCard key={l.id} loan={l} onPress={() => router.push(`/loans/${l.id}`)} />)
      )}

      {breakdown.length > 0 ? (
        <>
          <SectionTitle>ফান্ডভিত্তিক হিসাব</SectionTitle>
          {breakdown.map((b) => (
            <View
              key={b.fund_id}
              style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}
            >
              <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.text, marginBottom: 8 }}>{b.fund_name}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {[
                  ['জমা', b.deposited, colors.income],
                  ['ঋণ', b.borrowed, colors.loan],
                  ['ফেরত', b.repaid, colors.repayment],
                  ['বকেয়া', b.outstanding, colors.outstanding],
                ].map(([label, value, c]) => (
                  <View key={label} style={{ marginRight: 20 }}>
                    <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>{label}</Text>
                    <Text style={{ fontFamily: F.semi, fontSize: 13, color: c }}>{fmt(value)}</Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          ))}
        </>
      ) : null}

      <SectionTitle>লেজার</SectionTitle>
      <ExportButton dataset="person_ledger" opts={{ personId }} label="ডাউনলোড / শেয়ার" />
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
          placeholder="বিবরণ বা ফান্ড খুঁজুন"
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
      <ScreenHeader title={person.full_name} />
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
            message={search || typeFilter ? 'ফিল্টার বদলে দেখুন।' : 'এই ব্যক্তির সাথে এখনো কোনো জমা, ঋণ বা কিস্তি নেই।'}
          />
        }
        renderItem={({ item }) => (
          <PersonLedgerRow row={item} onPress={() => router.push(`/transactions/${item.id}`)} />
        )}
      />
    </SafeAreaView>
  );
}
