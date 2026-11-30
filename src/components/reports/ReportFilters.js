import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useApp } from '../../context/AppContext';
import Chip from '../Chip';
import Button from '../Button';
import TextField from '../TextField';
import SelectField from '../SelectField';
import { isValidDateStr, todayStr } from '../../utils/date';
import { toEnDigits } from '../../utils/money';

const PERIODS = [
  { value: 'today', label: 'আজ' },
  { value: 'week', label: 'এই সপ্তাহ' },
  { value: 'month', label: 'এই মাস' },
  { value: 'year', label: 'এই বছর' },
  { value: 'all', label: 'সব সময়' },
  { value: 'custom', label: 'কাস্টম' },
];

export default function ReportFilters({ showPeriod = true, period, onPeriod, onApplyCustom, funds, fundId, onFund }) {
  const { colors } = useApp();
  const [from, setFrom] = useState(`${todayStr().slice(0, 8)}01`);
  const [to, setTo] = useState(todayStr());
  const [err, setErr] = useState(null);

  function apply() {
    const f = toEnDigits(from.trim());
    const t = toEnDigits(to.trim());
    if (!isValidDateStr(f) || !isValidDateStr(t)) return setErr('তারিখ YYYY-MM-DD ফরম্যাটে দিন।');
    if (f > t) return setErr('শুরুর তারিখ শেষ তারিখের আগে হতে হবে।');
    setErr(null);
    onApplyCustom({ from: f, to: t });
  }

  return (
    <View>
      {showPeriod ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          {PERIODS.map((p) => (
            <Chip key={p.value} label={p.label} active={period === p.value} onPress={() => onPeriod(p.value)} />
          ))}
        </ScrollView>
      ) : null}
      {showPeriod && period === 'custom' ? (
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 12 }}>
          <TextField label="শুরু (YYYY-MM-DD)" value={from} onChangeText={setFrom} maxLength={10} keyboardType="numbers-and-punctuation" />
          <TextField label="শেষ (YYYY-MM-DD)" value={to} onChangeText={setTo} maxLength={10} keyboardType="numbers-and-punctuation" error={err} />
          <Button title="প্রয়োগ করুন" onPress={apply} />
        </View>
      ) : null}
      {funds ? (
        <SelectField
          value={fundId}
          options={funds.map((f) => ({ value: f.id, label: f.name }))}
          onChange={onFund}
          allowClear
          clearLabel="সব ফান্ড"
          placeholder="সব ফান্ড"
        />
      ) : null}
    </View>
  );
}
