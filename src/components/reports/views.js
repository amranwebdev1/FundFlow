import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { LineChart, PieChart } from 'react-native-chart-kit';
import { useRouter } from 'expo-router';
import { useApp } from '../../context/AppContext';
import { F } from '../../theme/fonts';
import StatTile from '../StatTile';
import BarRow from '../BarRow';
import TransactionRow from '../TransactionRow';
import LoanCard from '../LoanCard';
import { MONTHS_BN } from '../../constants/months';
import { paymentMethodLabel } from '../../constants/paymentMethods';
import { toBnDigits } from '../../utils/money';
import { formatDate, formatDateTime } from '../../utils/date';

const PALETTE = ['#047857', '#2563EB', '#EA580C', '#7C3AED', '#DC2626', '#0891B2', '#CA8A04', '#475569'];

function useR() {
  const { colors, fmt, settings } = useApp();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));
  return { colors, fmt, num, settings, hidden: settings.hide_balances === '1' };
}

function compact(n, num) {
  const v = Number(n);
  const s = v >= 1e7 ? `${+(v / 1e7).toFixed(1)}কো` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}ল` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}হা` : String(v);
  return num(s);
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

function Note({ children }) {
  const { colors } = useApp();
  return <Text style={{ fontFamily: F.regular, color: colors.textMuted, fontSize: 13 }}>{children}</Text>;
}

function Tiles({ children }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>{children}</View>;
}

function Metric({ label, value, color }) {
  const { colors } = useApp();
  return (
    <View style={{ marginRight: 18, marginBottom: 4 }}>
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.semi, fontSize: 13, color: color || colors.text }}>{value}</Text>
    </View>
  );
}

function bucketLabel(key, gran, num) {
  if (gran === 'day') return num(Number(key.slice(8)));
  if (gran === 'month') return MONTHS_BN[Number(key.slice(5, 7)) - 1];
  return num(key);
}

export function SummaryView({ data, chartW }) {
  const { colors, fmt, num, settings, hidden } = useR();
  const { totals, transfers, series, gran, range } = data;
  const max = Math.max(totals.deposits, totals.expenses, 1);
  const step = Math.max(1, Math.ceil(series.length / 6));
  const labels = series.map((s, i) => (i % step === 0 ? bucketLabel(s.key, gran, num) : ''));
  const has = series.some((s) => s.deposits > 0 || s.expenses > 0);
  const chartConfig = {
    backgroundColor: colors.surface, backgroundGradientFrom: colors.surface, backgroundGradientTo: colors.surface,
    decimalPlaces: 0, color: () => colors.textMuted, labelColor: () => colors.textMuted, propsForDots: { r: '3' },
  };

  return (
    <>
      <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginBottom: 8 }}>
        {formatDate(range.from, settings.numerals)} থেকে {formatDate(range.to, settings.numerals)}
      </Text>
      <Tiles>
        <StatTile label="মোট ডিপোজিট (আয়)" value={fmt(totals.deposits)} color={colors.income} />
        <StatTile label="মোট খরচ (ব্যয়)" value={fmt(totals.expenses)} color={colors.expense} />
        <StatTile label="নিট (ডিপোজিট − খরচ)" value={fmt(totals.net)} color={totals.net < 0 ? colors.expense : colors.primary} />
        <StatTile label="ঋণ প্রদান" value={fmt(totals.loans)} color={colors.loan} />
        <StatTile label="ঋণ ফেরত" value={fmt(totals.repayments)} color={colors.repayment} />
        <StatTile label={`ট্রান্সফার (${num(transfers.n)}টি)`} value={fmt(transfers.total)} />
      </Tiles>
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginBottom: 12 }}>
        ট্রান্সফার, ঋণ প্রদান ও ঋণ ফেরত আয়-ব্যয়ে ধরা হয়নি।
      </Text>

      <Card title="আয় বনাম খরচ">
        <BarRow label="ডিপোজিট" value={totals.deposits} max={max} color={colors.income} display={fmt(totals.deposits)} />
        <BarRow label="খরচ" value={totals.expenses} max={max} color={colors.expense} display={fmt(totals.expenses)} />
      </Card>

      <Card title="সময় অনুযায়ী কার্যকলাপ">
        {hidden ? (
          <Note>ব্যালেন্স লুকানো থাকায় চার্ট দেখানো হচ্ছে না।</Note>
        ) : !has ? (
          <Note>এই সময়ে কোনো জমা বা খরচ নেই।</Note>
        ) : series.length < 2 ? (
          <Note>চার্ট দেখাতে কমপক্ষে দুটি দিন বা মাস দরকার।</Note>
        ) : (
          <LineChart
            data={{
              labels,
              datasets: [
                { data: series.map((s) => Math.round(s.deposits / 100)), color: () => colors.income, strokeWidth: 2 },
                { data: series.map((s) => Math.round(s.expenses / 100)), color: () => colors.expense, strokeWidth: 2 },
              ],
              legend: ['ডিপোজিট', 'খরচ'],
            }}
            width={chartW}
            height={210}
            chartConfig={chartConfig}
            formatYLabel={(v) => compact(v, num)}
            bezier
            fromZero
            style={{ borderRadius: 12 }}
          />
        )}
      </Card>
    </>
  );
}

export function FundView({ rows }) {
  const { colors, fmt } = useR();
  const router = useRouter();
  if (rows.length === 0) return <Note>এখনো কোনো ফান্ড নেই।</Note>;
  return rows.map((r) => (
    <Pressable key={r.id} onPress={() => router.push(`/funds/${r.id}`)}>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: colors.text }}>
            {r.name}{r.status === 'archived' ? ' (আর্কাইভড)' : ''}
          </Text>
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: r.balance < 0 ? colors.expense : colors.primary }}>{fmt(r.balance)}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Metric label="ডিপোজিট" value={fmt(r.deposits)} color={colors.income} />
          <Metric label="খরচ" value={fmt(r.expenses)} color={colors.expense} />
          <Metric label="ঋণ প্রদান" value={fmt(r.loans)} color={colors.loan} />
          <Metric label="ঋণ ফেরত" value={fmt(r.repayments)} color={colors.repayment} />
          <Metric label="ট্রান্সফার প্রাপ্তি" value={fmt(r.transfer_in)} />
          <Metric label="ট্রান্সফার প্রদান" value={fmt(r.transfer_out)} />
        </View>
      </Card>
    </Pressable>
  ));
}

export function PersonView({ rows }) {
  const { colors, fmt } = useR();
  const router = useRouter();
  if (rows.length === 0) return <Note>এই সময়ে কোনো ব্যক্তির জমা, ঋণ বা কিস্তি নেই।</Note>;
  return rows.map((r) => (
    <Pressable key={r.id} onPress={() => router.push(`/people/${r.id}`)}>
      <Card>
        <Text style={{ fontFamily: F.bold, fontSize: 15, color: colors.text, marginBottom: 8 }}>{r.full_name}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Metric label="জমা" value={fmt(r.deposits)} color={colors.income} />
          <Metric label="ঋণ নিয়েছেন" value={fmt(r.loans)} color={colors.loan} />
          <Metric label="ফেরত দিয়েছেন" value={fmt(r.repayments)} color={colors.repayment} />
          <Metric label="বর্তমান বকেয়া" value={fmt(r.outstanding)} color={colors.outstanding} />
        </View>
      </Card>
    </Pressable>
  ));
}

export function CategoryView({ data, chartW }) {
  const { colors, fmt, num, hidden } = useR();
  if (data.rows.length === 0) return <Note>এই সময়ে কোনো খরচ নেই।</Note>;
  const pie = data.rows.slice(0, 8).map((r, i) => ({
    name: r.name,
    population: Math.round(r.total / 100),
    color: PALETTE[i % PALETTE.length],
    legendFontColor: colors.text,
    legendFontSize: 12,
  }));
  return (
    <>
      <Tiles>
        <StatTile label="মোট খরচ" value={fmt(data.total)} color={colors.expense} />
        <StatTile label="ক্যাটেগরির সংখ্যা" value={num(data.rows.length)} />
      </Tiles>
      {!hidden && pie.some((p) => p.population > 0) ? (
        <Card title="ক্যাটেগরি অনুযায়ী খরচ">
          <PieChart
            data={pie}
            width={chartW}
            height={170}
            chartConfig={{ color: () => colors.textMuted, labelColor: () => colors.textMuted }}
            accessor="population"
            backgroundColor="transparent"
            paddingLeft="0"
          />
        </Card>
      ) : null}
      <Card title="বিস্তারিত">
        {data.rows.map((r, i) => (
          <BarRow
            key={r.id}
            label={`${r.name} (${num(r.n)}টি, ${num(r.pct)}%)`}
            value={r.total}
            max={data.rows[0].total}
            color={PALETTE[i % PALETTE.length]}
            display={fmt(r.total)}
          />
        ))}
      </Card>
    </>
  );
}

export function DepositView({ data }) {
  const { colors, fmt, num } = useR();
  const router = useRouter();
  const { stats, byPerson, entries } = data;
  if (stats.n === 0) return <Note>এই সময়ে কোনো ডিপোজিট নেই।</Note>;
  const avg = Math.round(stats.total / stats.n);
  return (
    <>
      <Tiles>
        <StatTile label="মোট ডিপোজিট" value={fmt(stats.total)} color={colors.income} />
        <StatTile label="ডিপোজিটের সংখ্যা" value={num(stats.n)} />
        <StatTile label="গড় ডিপোজিট" value={fmt(avg)} />
      </Tiles>
      <Card title="শীর্ষ জমাদাতা">
        {byPerson.map((p, i) => (
          <BarRow
            key={`${p.name}-${i}`}
            label={`${p.name || 'ব্যক্তি ছাড়া'} (${num(p.n)}টি)`}
            value={p.total}
            max={byPerson[0].total}
            color={colors.income}
            display={fmt(p.total)}
          />
        ))}
      </Card>
      <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 8 }}>
        ডিপোজিটের তালিকা{stats.n > entries.length ? ` (সর্বশেষ ${num(entries.length)}টি)` : ''}
      </Text>
      {entries.map((t) => (
        <TransactionRow key={t.id} item={t} showFund onPress={() => router.push(`/transactions/${t.id}`)} />
      ))}
    </>
  );
}

export function LoanReportView({ data }) {
  const { colors, fmt, num } = useR();
  const router = useRouter();
  const { stats, loans } = data;
  if (loans.length === 0) return <Note>এই সময়ে কোনো ঋণ দেওয়া হয়নি।</Note>;
  return (
    <>
      <Tiles>
        <StatTile label="ঋণের সংখ্যা" value={num(stats.count)} />
        <StatTile label="মোট মূলধন" value={fmt(stats.principal)} color={colors.loan} />
        <StatTile label="এর মধ্যে ফেরত" value={fmt(stats.repaid)} color={colors.repayment} />
        <StatTile label="এর মধ্যে বকেয়া" value={fmt(stats.remaining)} color={colors.outstanding} />
      </Tiles>
      {stats.cancelled > 0 ? (
        <Note>{num(stats.cancelled)}টি বাতিল ঋণ যোগফলে ধরা হয়নি।</Note>
      ) : null}
      <View style={{ marginTop: 10 }}>
        {loans.map((l) => (
          <LoanCard key={l.id} loan={l} onPress={() => router.push(`/loans/${l.id}`)} />
        ))}
      </View>
    </>
  );
}

export function RepaymentView({ data }) {
  const { colors, fmt, num, settings } = useR();
  const router = useRouter();
  if (data.rows.length === 0) return <Note>এই সময়ে কোনো কিস্তি আদায় হয়নি।</Note>;
  return (
    <>
      <Tiles>
        <StatTile label="মোট কিস্তি আদায়" value={fmt(data.total)} color={colors.repayment} />
        <StatTile label="কিস্তির সংখ্যা" value={num(data.rows.length)} />
      </Tiles>
      {data.rows.map((r) => (
        <Pressable
          key={r.id}
          onPress={() => router.push(`/loans/${r.loan_id}`)}
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.text }}>{r.person_name}</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.repayment }}>{fmt(r.amount)}</Text>
          </View>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
            {r.fund_name} • {formatDateTime(r.paid_at, settings.numerals)}
            {r.payment_method ? ` • ${paymentMethodLabel(r.payment_method)}` : ''}
          </Text>
        </Pressable>
      ))}
    </>
  );
}

export function OutstandingView({ data }) {
  const { colors, fmt, num } = useR();
  const router = useRouter();
  if (data.loans.length === 0) return <Note>কারও কাছে কোনো বকেয়া নেই।</Note>;
  return (
    <>
      <Tiles>
        <StatTile label="মোট বকেয়া" value={fmt(data.total)} color={colors.outstanding} />
        <StatTile label="ঋণগ্রহীতার সংখ্যা" value={num(data.byPerson.length)} />
        <StatTile label="মেয়াদোত্তীর্ণ বকেয়া" value={fmt(data.overdueTotal)} color={data.overdueCount ? colors.expense : colors.text} />
        <StatTile label="মেয়াদোত্তীর্ণ ঋণ" value={`${num(data.overdueCount)}টি`} color={data.overdueCount ? colors.expense : colors.text} />
      </Tiles>
      <Card title="ঋণগ্রহীতা অনুযায়ী বকেয়া">
        {data.byPerson.map((p) => (
          <Pressable key={p.id} onPress={() => router.push(`/people/${p.id}`)}>
            <BarRow
              label={`${p.name} (${num(p.count)}টি ঋণ)`}
              value={p.total}
              max={data.byPerson[0].total}
              color={colors.outstanding}
              display={fmt(p.total)}
            />
          </Pressable>
        ))}
      </Card>
      <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 8 }}>বকেয়া ঋণের তালিকা</Text>
      {data.loans.map((l) => (
        <LoanCard key={l.id} loan={l} onPress={() => router.push(`/loans/${l.id}`)} />
      ))}
    </>
  );
}

export function TransferView({ data }) {
  const { colors, fmt, num, settings } = useR();
  const router = useRouter();
  if (data.rows.length === 0) return <Note>এই সময়ে কোনো ট্রান্সফার নেই।</Note>;
  return (
    <>
      <Tiles>
        <StatTile label="মোট ট্রান্সফার" value={fmt(data.total)} />
        <StatTile label="ট্রান্সফারের সংখ্যা" value={num(data.rows.length)} />
      </Tiles>
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginBottom: 12 }}>
        ট্রান্সফার আয় বা খরচ নয়, তাই মোট ব্যালেন্সে কোনো প্রভাব নেই।
      </Text>
      <Card title="ফান্ডভিত্তিক প্রবাহ">
        {data.flow.map((f) => (
          <View key={f.id} style={{ marginBottom: 8 }}>
            <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>{f.name}</Text>
            <View style={{ flexDirection: 'row', marginTop: 2 }}>
              <Metric label="প্রাপ্তি" value={fmt(f.in)} color={colors.income} />
              <Metric label="প্রদান" value={fmt(f.out)} color={colors.expense} />
              <Metric label="নিট" value={fmt(f.in - f.out)} color={f.in - f.out < 0 ? colors.expense : colors.primary} />
            </View>
          </View>
        ))}
      </Card>
      {data.rows.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => router.push(`/transfers/${t.id}`)}
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.semi, fontSize: 13, color: colors.text }}>
              {t.from_name} → {t.to_name}
            </Text>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.primary }}>{fmt(t.amount)}</Text>
          </View>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
            {formatDateTime(t.occurred_at, settings.numerals)}
          </Text>
        </Pressable>
      ))}
    </>
  );
}
