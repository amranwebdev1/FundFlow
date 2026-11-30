import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import TextField from '../../src/components/TextField';
import Button from '../../src/components/Button';
import Chip from '../../src/components/Chip';
import { FUND_CATEGORIES, FUND_COLORS } from '../../src/constants/fundCategories';
import { createFund, getFund, updateFund } from '../../src/services/fundService';
import { parseToPaisa, paisaToInput } from '../../src/utils/money';
import { toast } from '../../src/utils/toast';

export default function FundForm() {
  const { colors } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const editing = Boolean(id);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('personal');
  const [color, setColor] = useState(FUND_COLORS[0]);
  const [opening, setOpening] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(editing);

  useEffect(() => {
    if (!editing) return;
    (async () => {
      try {
        const f = await getFund(String(id));
        if (!f) {
          toast('ফান্ড পাওয়া যায়নি।');
          router.back();
          return;
        }
        setName(f.name);
        setDescription(f.description || '');
        setCategory(f.category);
        setColor(f.color || FUND_COLORS[0]);
        setOpening(f.opening_balance ? paisaToInput(f.opening_balance) : '');
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
      } finally {
        setLoading(false);
      }
    })();
  }, [editing, id, router]);

  async function submit() {
    const next = {};
    if (!name.trim()) next.name = 'ফান্ডের নাম দিতে হবে।';
    let paisa = 0;
    if (opening.trim()) {
      paisa = parseToPaisa(opening);
      if (paisa === null) next.opening = 'সঠিক টাকার পরিমাণ দিন (সর্বোচ্চ ২ দশমিক ঘর)।';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const input = { name, description, category, color, openingBalance: paisa };
      if (editing) await updateFund(String(id), input);
      else await createFund(input);
      toast(editing ? 'ফান্ড আপডেট হয়েছে।' : 'ফান্ড তৈরি হয়েছে।');
      router.back();
    } catch (e) {
      if (e.code === 'DUPLICATE' || e.code === 'REQUIRED' || e.code === 'TOO_LONG') setErrors({ name: e.message });
      else toast(e.message || 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={editing ? 'ফান্ড সম্পাদনা' : 'নতুন ফান্ড'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {loading ? null : (
            <>
              <TextField label="ফান্ডের নাম *" value={name} onChangeText={setName} placeholder="যেমন: পারিবারিক ফান্ড" error={errors.name} maxLength={100} />
              <TextField label="বিবরণ" value={description} onChangeText={setDescription} placeholder="ঐচ্ছিক" multiline maxLength={500} />

              <Text style={{ fontFamily: F.semi, color: colors.text, marginBottom: 6, fontSize: 14 }}>ক্যাটেগরি</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                {FUND_CATEGORIES.map((c) => (
                  <Chip key={c.value} label={c.label} active={category === c.value} onPress={() => setCategory(c.value)} />
                ))}
              </ScrollView>

              <Text style={{ fontFamily: F.semi, color: colors.text, marginBottom: 8, fontSize: 14 }}>রঙ</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                {FUND_COLORS.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setColor(c)}
                    style={{
                      width: 38, height: 38, borderRadius: 19, backgroundColor: c,
                      alignItems: 'center', justifyContent: 'center',
                      borderWidth: color === c ? 3 : 0, borderColor: colors.text,
                    }}
                  >
                    {color === c ? <Check size={18} color="#fff" /> : null}
                  </Pressable>
                ))}
              </View>

              <TextField
                label="প্রারম্ভিক ব্যালেন্স (৳)"
                value={opening}
                onChangeText={setOpening}
                placeholder="০"
                keyboardType="decimal-pad"
                error={errors.opening}
              />

              <Button title={editing ? 'আপডেট করুন' : 'ফান্ড তৈরি করুন'} onPress={submit} loading={saving} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
