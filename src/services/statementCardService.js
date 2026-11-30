import { getFund } from './fundService';
import { getFundLedger } from './ledgerService';
import { getPerson } from './peopleService';
import { getPersonLedger, getPersonSummary } from './personLedgerService';
import { typeLabel } from '../constants/typeLabels';
import { fundCategoryLabel } from '../constants/fundCategories';
import { formatMoney } from '../utils/money';
import { formatDate, formatDateTime, localIso } from '../utils/date';
import { AppError } from '../utils/errors';

const C = { green: '#16A34A', red: '#DC2626', loan: '#EA580C', blue: '#2563EB', amber: '#D97706', text: '#0F172A' };
const LIMIT = 8;

export async function buildStatementCard(kind, o, nums = 'bn') {
  const m = (p) => formatMoney(p, { numerals: nums });
  const footer = `তৈরি: ${formatDate(localIso(), nums)} • FundFlow`;

  if (kind === 'fund_ledger') {
    if (!o.fundId) throw new AppError('REQUIRED', 'ফান্ড নির্বাচন করুন।');
    const fund = await getFund(o.fundId);
    if (!fund) throw new AppError('NOT_FOUND', 'ফান্ড পাওয়া যায়নি।');
    const ledger = await getFundLedger(o.fundId, { order: 'desc' });
    const rows = ledger
      .filter((r) => r.id !== 'opening' && r.status === 'active')
      .slice(0, LIMIT)
      .map((r) => ({
        title: r.description || typeLabel(r.type),
        sub: `${typeLabel(r.type)} • ${formatDateTime(r.occurred_at, nums)}${r.person_name ? ` • ${r.person_name}` : ''}`,
        amount: `${r.direction === 'credit' ? '+' : '−'}${m(r.amount)}`,
        color: r.direction === 'credit' ? C.green : C.red,
      }));
    return {
      title: fund.name,
      subtitle: `ফান্ড স্টেটমেন্ট • ${fundCategoryLabel(fund.category)}`,
      headline: { label: 'বর্তমান ব্যালেন্স', value: m(fund.balance) },
      stats: [
        { label: 'মোট ডিপোজিট', value: m(fund.total_deposits), color: C.green },
        { label: 'মোট খরচ', value: m(fund.total_expenses), color: C.red },
        { label: 'ঋণ প্রদান', value: m(fund.total_loans), color: C.loan },
        { label: 'বকেয়া ঋণ', value: m(fund.outstanding), color: C.amber },
      ],
      rows,
      footer,
    };
  }

  if (kind === 'person_ledger') {
    if (!o.personId) throw new AppError('REQUIRED', 'ব্যক্তি নির্বাচন করুন।');
    const person = await getPerson(o.personId);
    if (!person) throw new AppError('NOT_FOUND', 'ব্যক্তি পাওয়া যায়নি।');
    const [sum, ledger] = await Promise.all([getPersonSummary(o.personId), getPersonLedger(o.personId, { order: 'desc' })]);
    const rows = ledger
      .filter((r) => r.status === 'active')
      .slice(0, LIMIT)
      .map((r) => ({
        title: r.description || typeLabel(r.type),
        sub: `${typeLabel(r.type)} • ${r.fund_name} • ${formatDateTime(r.occurred_at, nums)}`,
        amount: m(r.deposit || r.loan || r.repayment),
        color: r.deposit ? C.green : r.loan ? C.loan : C.blue,
      }));
    return {
      title: person.full_name,
      subtitle: 'ব্যক্তিগত স্টেটমেন্ট',
      headline: { label: 'বকেয়া ঋণ', value: m(sum.outstanding) },
      stats: [
        { label: 'মোট জমা', value: m(sum.deposited), color: C.green },
        { label: 'মোট ঋণ নিয়েছেন', value: m(sum.borrowed), color: C.loan },
        { label: 'মোট ফেরত দিয়েছেন', value: m(sum.repaid), color: C.blue },
      ],
      rows,
      footer,
    };
  }
  throw new AppError('UNSUPPORTED', 'এই ডেটার জন্য ছবি পাওয়া যায় না।');
}
