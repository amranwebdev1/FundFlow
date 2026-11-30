import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { toBnDigits } from '../utils/money';

export default function PersonCard({ person, onPress }) {
  const { colors, fmt, settings } = useApp();
  const archived = person.status === 'archived';
  const phone = person.phone
    ? settings.numerals === 'bn' ? toBnDigits(person.phone) : person.phone
    : null;
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
        borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 10,
        opacity: archived ? 0.7 : 1,
      }}
    >
      <View
        style={{
          width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary,
          alignItems: 'center', justifyContent: 'center', marginRight: 12,
        }}
      >
        <Text style={{ fontFamily: F.bold, fontSize: 18, color: '#fff' }}>
          {person.full_name.trim().charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: F.bold, fontSize: 15, color: colors.text }}>
          {person.full_name}{archived ? '  (আর্কাইভড)' : ''}
        </Text>
        {phone ? (
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>{phone}</Text>
        ) : null}
      </View>
      {person.outstanding > 0 ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted }}>বকেয়া</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.outstanding }}>{fmt(person.outstanding)}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
