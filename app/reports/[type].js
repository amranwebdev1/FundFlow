import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import ReportFilters from '../../src/components/reports/ReportFilters';
import ExportButton from '../../src/components/ExportButton';
import {
  CategoryView, DepositView, FundView, LoanReportView, OutstandingView, PersonView,
  RepaymentView, SummaryView, TransferView,
} from '../../src/components/reports/views';
import {
  getCategoryReport, getDepositReport, getFundwiseReport, getLoanReport, getOutstandingReport,
  getPersonwiseReport, getRepaymentReport, getSummaryReport, getTransferReport,
} from '../../src/services/reportService';
import { listFunds } from '../../src/services/fundService';
import { getRange } from '../../src/utils/date';
import { toast } from '../../src/utils/toast';

const CONFIG = {
  daily: { title: 'দৈনিক রিপোর্ট', kind: 'summary', period: 'today', fundFilter: true },
  weekly: { title: 'সাপ্তাহিক রিপোর্ট', kind: 'summary', period: 'week', fundFilter: true },
  monthly: { title: 'মাসিক রিপোর্ট', kind: 'summary', period: 'month', fundFilter: true },
  yearly: { title: 'বার্ষিক রিপোর্ট', kind: 'summary', period: 'year', fundFilter: true },
  custom: { title: 'কাস্টম রিপোর্ট', kind: 'summary', period: 'custom', fundFilter: true },
  fund: { title: 'ফান্ডভিত্তিক রিপোর্ট', kind: 'fund', period: 'month', fundFilter: false },
  person: { title: 'ব্যক্তিভিত্তিক রিপোর্ট', kind: 'person', period: 'month', fundFilter: true },
  category: { title: 'খরচের ক্যাটেগরি রিপোর্ট', kind: 'category', period: 'month', fundFilter: true },
  deposit: { title: 'ডিপোজিট রিপোর্ট', kind: 'deposit', period: 'month', fundFilter: true },
  loan: { title: 'ঋণ রিপোর্ট', kind: 'loan', period: 'month', fundFilter: true },
  repayment: { title: 'কিস্তি আদায় রিপোর্ট', kind: 'repayment', period: 'month', fundFilter: true },
  outstanding: { title: 'বকেয়া ঋণ রিপোর্ট', kind: 'outstanding', period: null, fundFilter: true },
  transfer: { title: 'ফান্ড ট্রান্সফার রিপোর্ট', kind: 'transfer', period: 'month', fundFilter: true },
};

function rangeFor(period, applied) {
  if (period === 'all') return { from: '0000-01-01T00:00:00', to: '9999-12-31T23:59:59' };
  if (period === 'custom') return applied ? getRange('custom', applied) : null;
  return getRange(period);
}

export default function ReportScreen() {
  const { colors } = useApp();
  const { width } = useWindowDimensions();
  const chartW = width - 32 - 28;
  const { type } = useLocalSearchParams();
  const cfg = CONFIG[String(type)];

  const [period, setPeriod] = useState(cfg?.period || null);
  const [applied, setApplied] = useState(null);
  const [fundId, setFundId] = useState(null);
  const [funds, setFunds] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const range = cfg?.period ? rangeFor(period, applied) : null;
  const from = range?.from;
  const to = range?.to;
  const kind = cfg?.kind;

  const load = useCallback(async () => {
    if (!kind) return;
    if (kind !== 'outstanding' && !from) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const opt = { fundId };
      const fundRows = await listFunds({ status: 'all' });
      setFunds(fundRows);
      let result;
      switch (kind) {
        case 'summary': result = await getSummaryReport(from, to, opt); break;
        case 'fund': result = await getFundwiseReport(from, to); break;
        case 'person': result = await getPersonwiseReport(from, to, opt); break;
        case 'category': result = await getCategoryReport(from, to, opt); break;
        case 'deposit': result = await getDepositReport(from, to, opt); break;
        case 'loan': result = await getLoanReport(from, to, opt); break;
        case 'repayment': result = await getRepaymentReport(from, to, opt); break;
        case 'outstanding': result = await getOutstandingReport(opt); break;
        case 'transfer': result = await getTransferReport(from, to, opt); break;
        default: result = null;
      }
      setData(result);
    } catch (e) {
      setData(null);
      toast(e.message || 'রিপোর্ট তৈরি করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [kind, from, to, fundId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!cfg) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title="রিপোর্ট" />
        <Text style={{ fontFamily: F.regular, color: colors.textMuted, padding: 16 }}>এই রিপোর্ট পাওয়া যায়নি।</Text>
      </SafeAreaView>
    );
  }

  let body = null;
  if (period === 'custom' && !applied && cfg.period) {
    body = <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>তারিখ দিয়ে "প্রয়োগ করুন" চাপুন।</Text>;
  } else if (loading) {
    body = <ActivityIndicator style={{ marginTop: 30 }} size="large" color={colors.primary} />;
  } else if (data) {
    switch (kind) {
      case 'summary': body = <SummaryView data={data} chartW={chartW} />; break;
      case 'fund': body = <FundView rows={data} />; break;
      case 'person': body = <PersonView rows={data} />; break;
      case 'category': body = <CategoryView data={data} chartW={chartW} />; break;
      case 'deposit': body = <DepositView data={data} />; break;
      case 'loan': body = <LoanReportView data={data} />; break;
      case 'repayment': body = <RepaymentView data={data} />; break;
      case 'outstanding': body = <OutstandingView data={data} />; break;
      case 'transfer': body = <TransferView data={data} />; break;
      default: body = null;
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={cfg.title} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <ReportFilters
          showPeriod={Boolean(cfg.period)}
          period={period}
          onPeriod={setPeriod}
          onApplyCustom={setApplied}
          funds={cfg.fundFilter ? funds : null}
          fundId={fundId}
          onFund={setFundId}
        />
        <ExportButton dataset="report" label="ডাউনলোড / শেয়ার" disabled={Boolean(cfg.period) && !from} opts={{ reportKind: kind, from, to, fundId }} />
        <View style={{ marginTop: 4 }}>{body}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
