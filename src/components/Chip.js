import React from 'react';
import { Pressable, Text } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function Chip({ label, active, onPress }) {
  const { colors } = useApp();
  return (
    <Pressable
      onPress={onPress}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        marginRight: 8,
        borderWidth: 1,
        borderColor: active ? colors.primary : colors.border,
        backgroundColor: active ? colors.primary : colors.surface,
      }}
    >
      <Text style={{ fontFamily: F.semi, fontSize: 13, color: active ? '#fff' : colors.text }}>{label}</Text>
    </Pressable>
  );
}
