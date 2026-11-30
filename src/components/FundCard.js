import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { fundCategoryLabel } from '../constants/fundCategories';

export default function FundCard({ fund, onPress }) {
  const { colors, fmt } = useApp();
  const archived = fund.status === 'archived';
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 14,
        marginBottom: 12,
        opacity: archived ? 0.7 : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: fund.color || colors.primary, marginRight: 8 }} />
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.bold, fontSize: 16, color: colors.text }}>
          {fund.name}
        </Text>
        {archived ? (
          <Text style={{ fontFamily: F.semi, fontSize: 11, color: colors.textMuted }}>আর্কাইভড</Text>
        ) : null}
      </View>
      <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
        {fundCategoryLabel(fund.category)}
      </Text>
      <Text style={{ fontFamily: F.bold, fontSize: 22, color: fund.balance < 0 ? colors.expense : colors.primary, marginTop: 8 }}>
        {fmt(fund.balance)}
      </Text>
      {fund.outstanding > 0 ? (
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.outstanding, marginTop: 2 }}>
          বকেয়া ঋণ: {fmt(fund.outstanding)}
        </Text>
      ) : null}
    </Pressable>
  );
}
