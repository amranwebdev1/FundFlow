import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { formatDateTime } from '../utils/date';

export default function PersonLedgerRow({ row, onPress }) {
  const { colors, fmt, settings } = useApp();
  const reversed = row.status === 'reversed';

  const Cell = ({ label, value, color }) => (
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: F.regular, fontSize: 10, color: colors.textMuted }}>{label}</Text>
      <Text
        style={{
          fontFamily: F.semi, fontSize: 12, marginTop: 1,
          color: value ? color : colors.textMuted,
          textDecorationLine: reversed && value ? 'line-through' : 'none',
        }}
      >
        {value ? fmt(value) : '—'}
      </Text>
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
        borderRadius: 14, padding: 12, marginBottom: 8, opacity: reversed ? 0.6 : 1,
      }}
    >
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>
        {formatDateTime(row.occurred_at, settings.numerals)} • {row.fund_name}{reversed ? ' • বাতিল' : ''}
      </Text>
      {row.description ? (
        <Text numberOfLines={2} style={{ fontFamily: F.regular, fontSize: 14, color: colors.text, marginTop: 3 }}>
          {row.description}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        <Cell label="জমা" value={row.deposit} color={colors.income} />
        <Cell label="ঋণ" value={row.loan} color={colors.loan} />
        <Cell label="ফেরত" value={row.repayment} color={colors.repayment} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.regular, fontSize: 10, color: colors.textMuted }}>বকেয়া</Text>
          <Text style={{ fontFamily: F.semi, fontSize: 12, color: colors.outstanding, marginTop: 1 }}>
            {fmt(row.outstanding_after)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
