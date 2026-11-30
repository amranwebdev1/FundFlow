import React from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function BarRow({ label, value, max, color, display }) {
  const { colors } = useApp();
  const pct = Math.min(100, (value / Math.max(max, 1)) * 100);
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.regular, fontSize: 13, color: colors.text, paddingRight: 8 }}>{label}</Text>
        <Text style={{ fontFamily: F.semi, fontSize: 13, color }}>{display}</Text>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.border, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: 10, backgroundColor: color }} />
      </View>
    </View>
  );
}
