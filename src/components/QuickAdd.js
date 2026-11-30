import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import Button from './Button';
import { toast } from '../utils/toast';

export default function QuickAdd({ placeholder, buttonLabel = 'যোগ করুন', onAdd }) {
  const { colors } = useApp();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  async function go() {
    if (!value.trim()) return;
    setBusy(true);
    try {
      await onAdd(value.trim());
      setValue('');
    } catch (e) {
      toast(e.message || 'যোগ করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' }}>
      <TextInput
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={{
          flex: 1, fontFamily: F.regular, color: colors.text, backgroundColor: colors.background,
          borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
        }}
      />
      <Button title={buttonLabel} onPress={go} loading={busy} />
    </View>
  );
}
