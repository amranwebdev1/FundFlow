import React from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function StatTile({ label, value, color }) {
  const { colors } = useApp();
  return (
    <View
      style={{
        width: '48.5%', backgroundColor: colors.surface, borderColor: colors.border,
        borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10,
      }}
    >
      <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.bold, fontSize: 17, color: color || colors.text, marginTop: 3 }}>{value}</Text>
    </View>
  );
}
