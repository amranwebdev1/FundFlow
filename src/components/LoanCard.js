import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { loanStatusColor, loanStatusLabel } from '../constants/loanStatus';
import { formatDate } from '../utils/date';

export default function LoanCard({ loan, onPress }) {
  const { colors, fmt, settings } = useApp();
  const color = loanStatusColor(loan.display_status, colors);
  const title = loan.person_name || loan.fund_name;

  const Cell = ({ label, value, c }) => (
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.semi, fontSize: 13, color: c || colors.text, marginTop: 1 }}>{value}</Text>
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{
        backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
        borderRadius: 14, padding: 12, marginBottom: 8,
        opacity: loan.display_status === 'cancelled' ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.bold, fontSize: 14, color: colors.text }}>
          {title}
        </Text>
        <View style={{ backgroundColor: color, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 }}>
          <Text style={{ fontFamily: F.semi, fontSize: 11, color: '#fff' }}>{loanStatusLabel(loan.display_status)}</Text>
        </View>
      </View>
      {loan.person_name ? (
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
          ফান্ড: {loan.fund_name}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        <Cell label="মূলধন" value={fmt(loan.principal)} c={colors.loan} />
        <Cell label="ফেরত" value={fmt(loan.repaid)} c={colors.repayment} />
        <Cell label="বকেয়া" value={fmt(loan.remaining)} c={colors.outstanding} />
      </View>
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 8 }}>
        ঋণের তারিখ: {formatDate(loan.loan_date, settings.numerals)}
        {loan.due_date ? `  •  মেয়াদ: ${formatDate(loan.due_date, settings.numerals)}` : ''}
      </Text>
    </Pressable>
  );
}
