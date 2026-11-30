import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Download, Share2 } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import SelectField from '../../src/components/SelectField';
import Button from '../../src/components/Button';
import ReportFilters from '../../src/components/reports/ReportFilters';
import { runExport, shareCsv } from '../../src/services/exportService';
import { runPdfExport } from '../../src/services/pdfService';
import { listFunds } from '../../src/services/fundService';
import { listPeople } from '../../src/services/peopleService';
import { listCategories } from '../../src/services/categoryService';
import { getRange } from '../../src/utils/date';
import { toBnDigits } from '../../src/utils/money';
import { TYPE_LABELS } from '../../src/constants/typeLabels';
import { toast } from '../../src/utils/toast';

const DATASETS = [
  { key: 'funds', label: 'ফান্ড', filters: [] },
  { key: 'people', label: 'ব্যক্তি', filters: [] },
  { key: 'transactions', label: 'সব লেনদেন', filters: ['date', 'fund', 'person', 'type'] },
  { key: 'fund_ledger', label: 'ফান্ডের লেজার', filters: ['date', 'fund!'] },
  { key: 'person_ledger', label: 'ব্যক্তিগত লেজার', filters: ['date', 'person!'] },
  { key: 'loans', label: 'ঋণ', filters: ['date', 'fund', 'person'] },
  { key: 'repayments', label: 'কিস্তি আদায়', filters: ['date', 'fund', 'person'] },
  { key: 'expenses', label: 'খরচ', filters: ['date', 'fund', 'person', 'category'] },
  { key: 'deposits', label: 'ডিপোজিট', filters: ['date', 'fund', 'person'] },
  { key: 'transfers', label: 'ফান্ড ট্রান্সফার', filters: ['date', 'fund'] },
  { key: 'categories', label: 'ক্যাটেগরি', filters: [] },
  { key: 'report', label: 'রিপোর্ট', filters: ['date', 'fund', 'reportKind!'] },
];

const REPORT_KINDS = [
  { value: 'summary', label: 'সারাংশ (সময়ভিত্তিক)' },
  { value: 'fund', label: 'ফান্ডভিত্তিক' },
  { value: 'person', label: 'ব্যক্তিভিত্তিক' },
  { value: 'category', label: 'খরচের ক্যাটেগরি' },
  { value: 'deposit', label: 'ডিপোজিট' },
  { value: 'loan', label: 'ঋণ' },
  { value: 'repayment', label: 'কিস্তি আদায়' },
  { value: 'outstanding', label: 'বকেয়া ঋণ' },
  { value: 'transfer', label: 'ফান্ড ট্রান্সফার' },
];

const BULK = ['funds', 'people', 'transactions', 'loans', 'repayments', 'expenses', 'deposits', 'transfers', 'categories'];
const labelOf = (key) => DATASETS.find((d) => d.key === key)?.label || key;

function ResultCard({ r, onShare }) {
  const { colors, settings } = useApp();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));
  const kb = Math.max(1, Math.round(r.size / 1024));
  return (
    <View style={{ backgroundColor: colors.surface, borderColor: r.error ? colors.expense : colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.text }}>{labelOf(r.key)}</Text>
      {r.error ? (
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.expense, marginTop: 2 }}>ব্যর্থ: {r.error}</Text>
      ) : (
        <>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
            {r.filename}
          </Text>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>
            {num(r.rows)}টি সারি • {num(kb)} KB
          </Text>
          <Button title="শেয়ার করুন" variant="outline" icon={Share2} onPress={() => onShare(r)} style={{ marginTop: 8, paddingVertical: 9 }} />
        </>
      )}
    </View>
  );
}

export default function ExportCenter() {
  const { colors, settings } = useApp();
  const [datasetKey, setDatasetKey] = useState('transactions');
  const [period, setPeriod] = useState('all');
  const [applied, setApplied] = useState(null);
  const [fundId, setFundId] = useState(null);
  const [personId, setPersonId] = useState(null);
  const [type, setType] = useState(null);
  const [categoryId, setCategoryId] = useState(null);
  const [reportKind, setReportKind] = useState(null);

  const [funds, setFunds] = useState([]);
  const [people, setPeople] = useState([]);
  const [categories, setCategories] = useState([]);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [f, p, c] = await Promise.all([listFunds({ status: 'all' }), listPeople({ status: 'all' }), listCategories()]);
        setFunds(f);
        setPeople(p);
        setCategories(c);
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
      }
    })();
  }, []);

  const cfg = DATASETS.find((d) => d.key === datasetKey);
  const has = (name) => cfg.filters.some((f) => f === name || f === `${name}!`);

  function buildOpts() {
    let range = {};
    if (has('date')) {
      if (period === 'custom') {
        if (!applied) throw new Error('তারিখ দিয়ে "প্রয়োগ করুন" চাপুন।');
        range = { from: `${applied.from}T00:00:00`, to: `${applied.to}T23:59:59` };
      } else if (period !== 'all') {
        range = getRange(period);
      }
    }
    if (cfg.filters.includes('fund!') && !fundId) throw new Error('ফান্ড নির্বাচন করুন।');
    if (cfg.filters.includes('person!') && !personId) throw new Error('ব্যক্তি নির্বাচন করুন।');
    if (cfg.filters.includes('reportKind!') && !reportKind) throw new Error('রিপোর্টের ধরন নির্বাচন করুন।');
    return {
      ...range,
      fundId: has('fund') ? fundId : null,
      personId: has('person') ? personId : null,
      type: has('type') ? type : null,
      categoryId: has('category') ? categoryId : null,
      reportKind: has('reportKind') ? reportKind : null,
    };
  }

  async function exportOne() {
    setBusy(true);
    try {
      const opts = buildOpts();
      const r = await runExport(datasetKey, opts, settings.language);
      setResults([r]);
      toast('ফাইল তৈরি হয়েছে।');
    } catch (e) {
      toast(e.message || 'এক্সপোর্ট করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  async function exportAll() {
    setBusy(true);
    const out = [];
    for (const key of BULK) {
      try {
        out.push(await runExport(key, {}, settings.language));
      } catch (e) {
        out.push({ key, error: e.message || 'ব্যর্থ' });
      }
    }
    setResults(out);
    setBusy(false);
    const ok = out.filter((x) => !x.error).length;
    toast(`${ok}টি ফাইল তৈরি হয়েছে।`);
  }

  async function exportPdf() {
    setBusy(true);
    try {
      const opts = buildOpts();
      const r = await runPdfExport(datasetKey, opts, settings.numerals);
      setResults([r]);
      toast('PDF তৈরি হয়েছে।');
    } catch (e) {
      toast(e.message || 'PDF তৈরি করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  async function share(r) {
    try {
      await shareCsv(r);
    } catch (e) {
      Alert.alert('ত্রুটি', e.message || 'শেয়ার করা যায়নি।');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="CSV এক্সপোর্ট" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginBottom: 12 }}>
          CSV শুধু দেখা ও বিশ্লেষণের জন্য। সম্পূর্ণ ব্যাকআপের জন্য আলাদা ব্যাকআপ সুবিধা ব্যবহার করুন।
        </Text>

        <SelectField
          label="কী এক্সপোর্ট করবেন"
          value={datasetKey}
          options={DATASETS.map((d) => ({ value: d.key, label: d.label }))}
          onChange={(v) => { setDatasetKey(v); setResults([]); }}
        />

        {has('reportKind') ? (
          <SelectField label="রিপোর্টের ধরন *" value={reportKind} options={REPORT_KINDS} onChange={setReportKind} />
        ) : null}

        {has('date') ? (
          <>
            <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text, marginBottom: 6 }}>সময়</Text>
            <ReportFilters period={period} onPeriod={setPeriod} onApplyCustom={setApplied} />
          </>
        ) : null}

        {has('fund') ? (
          <SelectField
            label={cfg.filters.includes('fund!') ? 'ফান্ড *' : 'ফান্ড'}
            value={fundId}
            options={funds.map((f) => ({ value: f.id, label: f.name }))}
            onChange={setFundId}
            allowClear={!cfg.filters.includes('fund!')}
            clearLabel="সব ফান্ড"
            placeholder={cfg.filters.includes('fund!') ? 'নির্বাচন করুন' : 'সব ফান্ড'}
          />
        ) : null}

        {has('person') ? (
          <SelectField
            label={cfg.filters.includes('person!') ? 'ব্যক্তি *' : 'ব্যক্তি'}
            value={personId}
            options={people.map((p) => ({ value: p.id, label: p.full_name }))}
            onChange={setPersonId}
            allowClear={!cfg.filters.includes('person!')}
            clearLabel="সবাই"
            placeholder={cfg.filters.includes('person!') ? 'নির্বাচন করুন' : 'সবাই'}
          />
        ) : null}

        {has('type') ? (
          <SelectField
            label="লেনদেনের ধরন"
            value={type}
            options={Object.entries(TYPE_LABELS).filter(([k]) => k !== 'opening_balance').map(([value, label]) => ({ value, label }))}
            onChange={setType}
            allowClear
            clearLabel="সব ধরন"
            placeholder="সব ধরন"
          />
        ) : null}

        {has('category') ? (
          <SelectField
            label="খরচের ক্যাটেগরি"
            value={categoryId}
            options={categories.map((c) => ({ value: c.id, label: c.name_bn }))}
            onChange={setCategoryId}
            allowClear
            clearLabel="সব ক্যাটেগরি"
            placeholder="সব ক্যাটেগরি"
          />
        ) : null}

        <Button title="CSV তৈরি করুন" icon={Download} onPress={exportOne} loading={busy} style={{ marginTop: 4 }} />
        <Button title="PDF তৈরি করুন" variant="outline" onPress={exportPdf} disabled={busy} style={{ marginTop: 10 }} />
        <Button title="সব ডেটা একসাথে (আলাদা ফাইল)" variant="outline" onPress={exportAll} disabled={busy} style={{ marginTop: 10 }} />

        {results.length > 0 ? (
          <View style={{ marginTop: 20 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 8 }}>তৈরি ফাইল</Text>
            {results.map((r, i) => (
              <ResultCard key={`${r.key}-${i}`} r={r} onShare={share} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
