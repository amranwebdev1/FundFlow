import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function Button({ title, onPress, variant = 'primary', loading = false, disabled = false, icon: Icon, style }) {
  const { colors } = useApp();
  const bg = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.expense : 'transparent';
  const fg = variant === 'outline' ? colors.text : '#fff';
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingVertical: 13,
          paddingHorizontal: 16,
          borderRadius: 12,
          backgroundColor: bg,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderColor: colors.border,
          opacity: off ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : Icon ? <Icon size={18} color={fg} /> : null}
      <Text style={{ fontFamily: F.semi, color: fg, fontSize: 15 }}>{title}</Text>
    </Pressable>
  );
}
