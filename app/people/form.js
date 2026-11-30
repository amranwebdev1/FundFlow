import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import ScreenHeader from '../../src/components/ScreenHeader';
import TextField from '../../src/components/TextField';
import Button from '../../src/components/Button';
import Chip from '../../src/components/Chip';
import { createPerson, getPerson, updatePerson } from '../../src/services/peopleService';
import { toast } from '../../src/utils/toast';

export default function PersonForm() {
  const { colors } = useApp();
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const editing = Boolean(id);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(editing);

  useEffect(() => {
    if (!editing) return;
    (async () => {
      try {
        const p = await getPerson(String(id));
        if (!p) {
          toast('ব্যক্তি পাওয়া যায়নি।');
          router.back();
          return;
        }
        setFullName(p.full_name);
        setPhone(p.phone || '');
        setWhatsapp(p.whatsapp || '');
        setEmail(p.email || '');
        setAddress(p.address || '');
        setNotes(p.notes || '');
      } catch (e) {
        toast(e.message || 'লোড করা যায়নি।');
      } finally {
        setLoading(false);
      }
    })();
  }, [editing, id, router]);

  async function submit() {
    if (!fullName.trim()) {
      setErrors({ name: 'নাম দিতে হবে।' });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const input = { fullName, phone, whatsapp, email, address, notes };
      if (editing) await updatePerson(String(id), input);
      else await createPerson(input);
      toast(editing ? 'তথ্য আপডেট হয়েছে।' : 'ব্যক্তি যোগ হয়েছে।');
      router.back();
    } catch (e) {
      const map = { REQUIRED: 'name', TOO_LONG: 'name', PHONE: 'phone', WHATSAPP: 'whatsapp', EMAIL: 'email' };
      if (map[e.code]) setErrors({ [map[e.code]]: e.message });
      else toast(e.message || 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title={editing ? 'ব্যক্তির তথ্য সম্পাদনা' : 'নতুন ব্যক্তি'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {loading ? null : (
            <>
              <TextField label="পূর্ণ নাম *" value={fullName} onChangeText={setFullName} error={errors.name} maxLength={100} />
              <TextField
                label="মোবাইল নম্বর"
                value={phone}
                onChangeText={setPhone}
                placeholder="01712345678"
                keyboardType="phone-pad"
                error={errors.phone}
                maxLength={20}
              />
              <TextField
                label="হোয়াটসঅ্যাপ নম্বর"
                value={whatsapp}
                onChangeText={setWhatsapp}
                placeholder="01712345678"
                keyboardType="phone-pad"
                error={errors.whatsapp}
                maxLength={20}
              />
              {phone.trim() && whatsapp.trim() !== phone.trim() ? (
                <View style={{ flexDirection: 'row', marginTop: -6, marginBottom: 14 }}>
                  <Chip label="হোয়াটসঅ্যাপ নম্বর মোবাইলের মতোই" active={false} onPress={() => setWhatsapp(phone)} />
                </View>
              ) : null}
              <TextField
                label="ইমেইল"
                value={email}
                onChangeText={setEmail}
                placeholder="ঐচ্ছিক"
                keyboardType="email-address"
                autoCapitalize="none"
                error={errors.email}
                maxLength={100}
              />
              <TextField label="ঠিকানা" value={address} onChangeText={setAddress} placeholder="ঐচ্ছিক" maxLength={200} />
              <TextField label="ব্যক্তিগত নোট" value={notes} onChangeText={setNotes} placeholder="ঐচ্ছিক" multiline maxLength={1000} />
              <Button title={editing ? 'আপডেট করুন' : 'সংরক্ষণ করুন'} onPress={submit} loading={saving} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
