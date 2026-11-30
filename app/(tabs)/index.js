import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LineChart, PieChart } from 'react-native-chart-kit';
import Screen from '../../src/components/Screen';
import Chip from '../../src/components/Chip';
import { Eye, EyeOff } from 'lucide-react-native';
import BackupReminder from '../../src/components/BackupReminder';
import Button from '../../src/components/Button';
import TextField from '../../src/components/TextField';
import TransactionRow from '../../src/components/TransactionRow';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import { getDashboardTotals } from '../../src/services/ledgerService';
import { listFunds } from '../../src/services/fundService';
import {
  getLoanProgress, getMonthlySeries, getPeriodStats, getRecentTransactions, getTopBorrowers,
} from '../../src/services/dashboardService';
import { getRange, isValidDateStr, todayStr } from '../../src/utils/date';
import { toBnDigits, toEnDigits } from '../../src/utils/money';
import { toast } from '../../src/utils/toast';

const PERIODS = [
  { value: 'today', label: 'আজ' },
  { value: 'week', label: 'এই সপ্তাহ' },
  { value: 'month', label: 'এই মাস' },
  { value: 'year', label: 'এই বছর' },
  { value: 'custom', label: 'কাস্টম' },
];
const PERIOD_LABEL = { today: 'আজ', week: 'এই সপ্তাহ', month: 'এই মাস', year: 'এই বছর', custom: 'নির্বাচিত সময়' };
const FALLBACK_COLORS = ['#047857', '#2563EB', '#EA580C', '#7C3AED', '#DC2626', '#0891B2', '#CA8A04', '#475569'];
const ZERO_STATS = { deposits: 0, expenses: 0, loans: 0, repayments: 0 };

function compact(n) {
  const v = Number(n);
  if (v >= 1e7) return `${+(v / 1e7).toFixed(1)}কো`;
  if (v >= 1e5) return `${+(v / 1e5).toFixed(1)}ল`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(1)}হা`;
  return String(v);
}

function Card({ title, children }) {
  const { colors } = useApp();
  return (
    <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14 }}>
      {title ? <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 10 }}>{title}</Text> : null}
      {children}
    </View>
  );
}

function MiniStat({ label, value, color }) {
  const { colors } = useApp();
  return (
    <View style={{ width: '48.5%', backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 }}>
      <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.bold, fontSize: 17, color: color || colors.text, marginTop: 3 }}>{value}</Text>
    </View>
  );
}

function Bar({ label, value, max, color, display }) {
  const { colors } = useApp();
  const pct = Math.min(100, (value / Math.max(max, 1)) * 100);
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text }}>{label}</Text>
        <Text style={{ fontFamily: F.semi, fontSize: 13, color }}>{display}</Text>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: 10, backgroundColor: color }} />
      </View>
    </View>
  );
}

export default function Dashboard() {
  const { colors, fmt, settings, update } = useApp();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const chartW = width - 32 - 28;
  const hidden = settings.hide_balances === '1';
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));

  const [period, setPeriod] = useState('month');
  const [customFrom, setCustomFrom] = useState(`${todayStr().slice(0, 8)}01`);
  const [customTo, setCustomTo] = useState(todayStr());
  const [applied, setApplied] = useState(null);
  const [customError, setCustomError] = useState(null);

  const [totals, setTotals] = useState({ cash: 0, outstanding: 0, assets: 0 });
  const [stats, setStats] = useState(ZERO_STATS);
  const [series, setSeries] = useState([]);
  const [funds, setFunds] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loan, setLoan] = useState({ principal: 0, repaid: 0, open_count: 0 });
  const [borrowers, setBorrowers] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      let range = null;
      if (period === 'custom') range = applied ? getRange('custom', applied) : null;
      else range = getRange(period);

      const [t, s, m, f, r, lp, tb] = await Promise.all([
        getDashboardTotals(),
        range ? getPeriodStats(range.from, range.to) : Promise.resolve(ZERO_STATS),
        getMonthlySeries(6),
        listFunds({ status: 'active' }),
        getRecentTransactions(5),
        getLoanProgress(),
        getTopBorrowers(5),
      ]);
      setTotals(t); setStats(s); setSeries(m); setFunds(f); setRecent(r); setLoan(lp); setBorrowers(tb);
    } catch (e) {
      toast(e.message || 'ড্যাশবোর্ড লোড করা যায়নি।');
    } finally {
      setRefreshing(false);
    }
  }, [period, applied]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function applyCustom() {
    const from = toEnDigits(customFrom.trim());
    const to = toEnDigits(customTo.trim());
    if (!isValidDateStr(from) || !isValidDateStr(to)) {
      setCustomError('তারিখ YYYY-MM-DD ফরম্যাটে দিন।');
      return;
    }
    if (from > to) {
      setCustomError('শুরুর তারিখ শেষ তারিখের আগে হতে হবে।');
      return;
    }
    setCustomError(null);
    setApplied({ from, to });
  }

  const label = PERIOD_LABEL[period];
  const maxIE = Math.max(stats.deposits, stats.expenses, 1);
  const loanPct = loan.principal > 0 ? Math.round((loan.repaid / loan.principal) * 100) : 0;

  const chartConfig = {
    backgroundColor: colors.surface,
    backgroundGradientFrom: colors.surface,
    backgroundGradientTo: colors.surface,
    decimalPlaces: 0,
    color: () => colors.textMuted,
    labelColor: () => colors.textMuted,
    propsForDots: { r: '3' },
  };
  const monthHasData = series.some((m) => m.deposits > 0 || m.expenses > 0);
  const pieData = funds
    .filter((f) => f.balance > 0)
    .map((f, i) => ({
      name: f.name,
      population: Math.round(f.balance / 100),
      color: f.color || FALLBACK_COLORS[i % FALLBACK_COLORS.length],
      legendFontColor: colors.text,
      legendFontSize: 12,
    }));

  return (
    <Screen title="ড্যাশবোর্ড" refreshing={refreshing} onRefresh={load}>
      <BackupReminder />
      <View style={{ backgroundColor: colors.primary, borderRadius: 18, padding: 18, marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontFamily: F.regular, color: '#ffffffcc', fontSize: 13 }}>মোট নগদ ব্যালেন্স (সব ফান্ড)</Text>
          <Pressable onPress={() => update('hide_balances', settings.hide_balances === '1' ? '0' : '1').catch(() => {})} hitSlop={12}>
            {settings.hide_balances === '1' ? <EyeOff size={20} color="#fff" /> : <Eye size={20} color="#fff" />}
          </Pressable>
        </View>
        <Text style={{ fontFamily: F.bold, color: '#fff', fontSize: 32, marginTop: 4 }}>{fmt(totals.cash)}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <MiniStat label="বকেয়া ঋণ" value={fmt(totals.outstanding)} color={colors.outstanding} />
        <MiniStat label="মোট সম্পদ (নগদ + বকেয়া)" value={fmt(totals.assets)} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
        {PERIODS.map((p) => (
          <Chip key={p.value} label={p.label} active={period === p.value} onPress={() => setPeriod(p.value)} />
        ))}
      </ScrollView>

      {period === 'custom' ? (
        <Card>
          <TextField label="শুরু (YYYY-MM-DD)" value={customFrom} onChangeText={setCustomFrom} maxLength={10} keyboardType="numbers-and-punctuation" />
          <TextField label="শেষ (YYYY-MM-DD)" value={customTo} onChangeText={setCustomTo} maxLength={10} keyboardType="numbers-and-punctuation" error={customError} />
          <Button title="প্রয়োগ করুন" onPress={applyCustom} />
        </Card>
      ) : null}

      <Text style={{ fontFamily: F.semi, color: colors.textMuted, fontSize: 13, marginVertical: 8 }}>
        সময়: {label}
        {period === 'custom' && !applied ? ' (তারিখ দিয়ে প্রয়োগ করুন)' : ''}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <MiniStat label="মোট ডিপোজিট" value={fmt(stats.deposits)} color={colors.income} />
        <MiniStat label="মোট খরচ" value={fmt(stats.expenses)} color={colors.expense} />
        <MiniStat label="ঋণ প্রদান" value={fmt(stats.loans)} color={colors.loan} />
        <MiniStat label="ঋণ ফেরত" value={fmt(stats.repayments)} color={colors.repayment} />
      </View>

      <Card title={`আয় বনাম খরচ (${label})`}>
        <Bar label="জমা" value={stats.deposits} max={maxIE} color={colors.income} display={fmt(stats.deposits)} />
        <Bar label="খরচ" value={stats.expenses} max={maxIE} color={colors.expense} display={fmt(stats.expenses)} />
      </Card>

      <Card title="মাসিক কার্যকলাপ (শেষ ৬ মাস)">
        {hidden ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>ব্যালেন্স লুকানো থাকায় চার্ট দেখানো হচ্ছে না।</Text>
        ) : !monthHasData ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>এই সময়ে কোনো জমা বা খরচ নেই।</Text>
        ) : (
          <LineChart
            data={{
              labels: series.map((m) => m.label),
              datasets: [
                { data: series.map((m) => Math.round(m.deposits / 100)), color: () => colors.income, strokeWidth: 2 },
                { data: series.map((m) => Math.round(m.expenses / 100)), color: () => colors.expense, strokeWidth: 2 },
              ],
              legend: ['জমা', 'খরচ'],
            }}
            width={chartW}
            height={210}
            chartConfig={chartConfig}
            formatYLabel={(v) => {
              const c = compact(v);
              return settings.numerals === 'bn' ? toBnDigits(c) : c;
            }}
            bezier
            fromZero
            style={{ borderRadius: 12 }}
          />
        )}
      </Card>

      <Card title="ফান্ডভিত্তিক ব্যালেন্স">
        {hidden ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>ব্যালেন্স লুকানো থাকায় চার্ট দেখানো হচ্ছে না।</Text>
        ) : funds.length === 0 ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>এখনো কোনো ফান্ড নেই।</Text>
        ) : (
          <>
            {pieData.length > 0 ? (
              <PieChart
                data={pieData}
                width={chartW}
                height={160}
                chartConfig={chartConfig}
                accessor="population"
                backgroundColor="transparent"
                paddingLeft="0"
              />
            ) : (
              <Text style={{ fontFamily: F.regular, color: colors.textMuted, marginBottom: 8 }}>কোনো ফান্ডে ধনাত্মক ব্যালেন্স নেই।</Text>
            )}
            {funds.map((f) => (
              <Pressable key={f.id} onPress={() => router.push(`/funds/${f.id}`)} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Text style={{ fontFamily: F.regular, color: colors.text }}>{f.name}</Text>
                <Text style={{ fontFamily: F.semi, color: f.balance < 0 ? colors.expense : colors.text }}>{fmt(f.balance)}</Text>
              </Pressable>
            ))}
          </>
        )}
      </Card>

      <Card title="ঋণ ফেরতের অগ্রগতি">
        {loan.principal === 0 ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>এখনো কোনো ঋণ দেওয়া হয়নি।</Text>
        ) : (
          <>
            <Bar label={`ফেরত ${num(loanPct)}%`} value={loan.repaid} max={loan.principal} color={colors.repayment} display={`${fmt(loan.repaid)} / ${fmt(loan.principal)}`} />
            <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>
              চলমান ঋণ: {num(loan.open_count)}টি • বকেয়া: {fmt(totals.outstanding)}
            </Text>
          </>
        )}
      </Card>

      <Card title="শীর্ষ ঋণগ্রহীতা (বকেয়া অনুযায়ী)">
        {borrowers.length === 0 ? (
          <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>কারও কাছে বকেয়া নেই।</Text>
        ) : (
          borrowers.map((b, i) => (
            <View key={b.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
              <Text style={{ fontFamily: F.regular, color: colors.text }}>{num(i + 1)}. {b.full_name}</Text>
              <Text style={{ fontFamily: F.semi, color: colors.outstanding }}>{fmt(b.outstanding)}</Text>
            </View>
          ))
        )}
      </Card>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text }}>সাম্প্রতিক লেনদেন</Text>
        <Pressable onPress={() => router.push('/transactions')}>
          <Text style={{ fontFamily: F.semi, color: colors.primary }}>সব দেখুন</Text>
        </Pressable>
      </View>
      {recent.length === 0 ? (
        <Text style={{ fontFamily: F.regular, color: colors.textMuted, marginBottom: 80 }}>এখনো কোনো লেনদেন নেই। নিচের (+) বাটন চাপুন।</Text>
      ) : (
        <View style={{ marginBottom: 80 }}>
          {recent.map((t) => (
            <TransactionRow key={t.id} item={t} showFund onPress={() => router.push(`/transactions/${t.id}`)} />
          ))}
        </View>
      )}
    </Screen>
  );
}
