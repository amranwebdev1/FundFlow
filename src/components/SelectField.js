import React, { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function SelectField({
  label, value, options, onChange, placeholder = 'নির্বাচন করুন',
  error, allowClear = false, clearLabel = 'কোনোটি নয়', footer,
}) {
  const { colors } = useApp();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const data = allowClear ? [{ value: null, label: clearLabel }, ...options] : options;

  return (
    <View style={{ marginBottom: 14 }}>
      {label ? (
        <Text style={{ fontFamily: F.semi, color: colors.text, marginBottom: 6, fontSize: 14 }}>{label}</Text>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: error ? colors.expense : colors.border,
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 12,
        }}
      >
        <Text style={{ fontFamily: F.regular, fontSize: 15, color: selected ? colors.text : colors.textMuted, flex: 1 }}>
          {selected ? selected.label : placeholder}
        </Text>
        <ChevronDown size={18} color={colors.textMuted} />
      </Pressable>
      {error ? (
        <Text style={{ fontFamily: F.regular, color: colors.expense, fontSize: 12, marginTop: 4 }}>{error}</Text>
      ) : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
            <Pressable
              onPress={() => {}}
              style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '70%', padding: 16 }}
            >
              <Text style={{ fontFamily: F.bold, fontSize: 17, color: colors.text, marginBottom: 8 }}>
                {label || placeholder}
              </Text>
              <FlatList
                data={data}
                keyExtractor={(o) => String(o.value)}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  <Text style={{ fontFamily: F.regular, color: colors.textMuted, paddingVertical: 12 }}>কিছু পাওয়া যায়নি।</Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => { onChange(item.value); setOpen(false); }}
                    style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border }}
                  >
                    <Text
                      style={{
                        fontFamily: item.value === value ? F.bold : F.regular,
                        fontSize: 15,
                        color: item.value === value ? colors.primary : colors.text,
                      }}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                )}
              />
              {typeof footer === 'function' ? footer(() => setOpen(false)) : footer}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
