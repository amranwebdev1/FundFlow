import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { typeColor, typeLabel } from '../constants/typeLabels';
import { formatDateTime } from '../utils/date';

export default function TransactionRow({ item, onPress, showBalance = false, showFund = false }) {
  const { colors, fmt, settings } = useApp();
  const reversed = item.status === 'reversed';
  const credit = item.direction === 'credit';
  const amountColor = reversed ? colors.textMuted : credit ? colors.income : colors.expense;
  const sub = [
    showFund ? item.fund_name : null,
    item.person_name,
    item.occurred_at ? formatDateTime(item.occurred_at, settings.numerals) : null,
  ].filter(Boolean).join(' • ');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 14,
        padding: 12,
        marginBottom: 8,
        opacity: reversed ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={{ fontFamily: F.semi, fontSize: 13, color: typeColor(item.type, colors) }}>
            {typeLabel(item.type)}
            {reversed ? '  (বাতিল)' : ''}
          </Text>
          {item.description ? (
            <Text
              numberOfLines={2}
              style={{
                fontFamily: F.regular, fontSize: 14, color: colors.text, marginTop: 2,
                textDecorationLine: reversed ? 'line-through' : 'none',
              }}
            >
              {item.description}
            </Text>
          ) : null}
          {sub ? (
            <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 3 }}>{sub}</Text>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text
            style={{
              fontFamily: F.bold, fontSize: 15, color: amountColor,
              textDecorationLine: reversed ? 'line-through' : 'none',
            }}
          >
            {credit ? '+' : '−'}{fmt(item.amount)}
          </Text>
          {showBalance && item.running_balance != null ? (
            <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 3 }}>
              ব্যালেন্স: {fmt(item.running_balance)}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
