import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function ChoiceRow({ label, hint, options, value, onChange }) {
  const { colors } = useApp();
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>{label}</Text>
      {hint ? <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>{hint}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              style={{
                flex: 1, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12, alignItems: 'center', borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? colors.primary : colors.background,
              }}
            >
              <Text style={{ fontFamily: F.semi, fontSize: 13, textAlign: 'center', color: active ? '#fff' : colors.text }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
