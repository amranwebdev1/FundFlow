import React from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../context/AppContext';

export default function EmptyState({ icon: Icon, title, message }) {
  const { colors } = useApp();
  return (
    <View style={{ alignItems: 'center', padding: 32 }}>
      {Icon ? <Icon size={44} color={colors.textMuted} /> : null}
      <Text
        style={{
          fontFamily: 'NotoSansBengali_600SemiBold',
          fontSize: 17,
          color: colors.text,
          marginTop: 12,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          fontFamily: 'NotoSansBengali_400Regular',
          color: colors.textMuted,
          textAlign: 'center',
          marginTop: 6,
        }}
      >
        {message}
      </Text>
    </View>
  );
}
