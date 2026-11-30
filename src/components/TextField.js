import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function TextField({ label, error, multiline, ...props }) {
  const { colors } = useApp();
  return (
    <View style={{ marginBottom: 14 }}>
      {label ? (
        <Text style={{ fontFamily: F.semi, color: colors.text, marginBottom: 6, fontSize: 14 }}>{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        {...props}
        style={{
          fontFamily: F.regular,
          fontSize: 15,
          color: colors.text,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: error ? colors.expense : colors.border,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 10,
          minHeight: multiline ? 80 : undefined,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
      {error ? (
        <Text style={{ fontFamily: F.regular, color: colors.expense, fontSize: 12, marginTop: 4 }}>{error}</Text>
      ) : null}
    </View>
  );
}
