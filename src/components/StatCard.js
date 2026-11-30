import React from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../context/AppContext';

export default function StatCard({ label, value, accent }) {
  const { colors } = useApp();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        elevation: 1,
      }}
    >
      <Text
        style={{ fontFamily: 'NotoSansBengali_400Regular', color: colors.textMuted, fontSize: 13 }}
      >
        {label}
      </Text>
      <Text
        style={{
          fontFamily: 'NotoSansBengali_700Bold',
          color: accent || colors.text,
          fontSize: 24,
          marginTop: 4,
        }}
      >
        {value}
      </Text>
    </View>
  );
}
