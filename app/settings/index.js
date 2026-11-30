import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import ChoiceRow from '../../src/components/ChoiceRow';
import SelectField from '../../src/components/SelectField';
import { listFunds } from '../../src/services/fundService';
import { listBackups } from '../../src/services/backupService';
import { formatDateTime, localIso } from '../../src/utils/date';
import { formatDate } from '../../src/utils/date';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

function Section({ title, children }) {
  const { colors } = useApp();
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 10 }}>{title}</Text>
      <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, paddingBottom: 0 }}>
        {children}
      </View>
    </View>
  );
}

function LinkRow({ title, sub, onPress }) {
  const { colors } = useApp();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', paddingBottom: 16 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>{title}</Text>
        {sub ? <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{sub}</Text> : null}
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { colors, settings, update } = useApp();
  const router = useRouter();
  const nums = settings.numerals;
  const [funds, setFunds] = useState([]);
  const [lastBackup, setLastBackup] = useState(null);

  const load = useCallback(async () => {
    try {
      const [f, b] = await Promise.all([listFunds({ status: 'active' }), listBackups()]);
      setFunds(f);
      setLastBackup(b.find((x) => x.kind === 'manual') || null);
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function set(key, value) {
    try {
      await update(key, value);
    } catch (e) {
      toast(e.message || 'সংরক্ষণ করা যায়নি।');
    }
  }

  async function setOverdraft(v) {
    if (v === '1') {
      const ok = await confirm(
        'ওভারড্রাফট চালু করবেন?',
        'চালু থাকলে ফান্ডে যা আছে তার চেয়ে বেশি খরচ, ঋণ বা ট্রান্সফার করা যাবে এবং ফান্ডের ব্যালেন্স ঋণাত্মক হতে পারবে। হিসাবের ভুল ধরা কঠিন হয়, তাই সাধারণত বন্ধ রাখাই নিরাপদ।',
        'চালু করুন'
      );
      if (!ok) return;
    }
    await set('allow_overdraft', v);
  }

  const defaultFundValid = funds.some((f) => f.id === settings.default_fund);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="সেটিংস" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Section title="দেখা ও ফরম্যাট">
          <ChoiceRow
            label="থিম"
            value={settings.theme}
            onChange={(v) => set('theme', v)}
            options={[
              { value: 'system', label: 'সিস্টেম' },
              { value: 'light', label: 'লাইট' },
              { value: 'dark', label: 'ডার্ক' },
            ]}
          />
          <ChoiceRow
            label="সংখ্যার ধরন"
            value={settings.numerals}
            onChange={(v) => set('numerals', v)}
            options={[
              { value: 'bn', label: '১২৩ (বাংলা)' },
              { value: 'en', label: '123 (English)' },
            ]}
          />
          <ChoiceRow
            label="তারিখ দেখানোর ধরন"
            hint={`এখন: ${formatDate(localIso(), nums)}  (ফর্মে তারিখ লেখা সবসময় YYYY-MM-DD)`}
            value={settings.date_format || 'dmy'}
            onChange={(v) => set('date_format', v)}
            options={[
              { value: 'dmy', label: 'দিন/মাস/বছর' },
              { value: 'ymd', label: 'বছর-মাস-দিন' },
              { value: 'mdy', label: 'মাস/দিন/বছর' },
            ]}
          />
          <ChoiceRow
            label="ব্যালেন্স দেখানো"
            hint="লুকালে সব টাকার অঙ্ক ৳ •••• দেখায়।"
            value={settings.hide_balances}
            onChange={(v) => set('hide_balances', v)}
            options={[
              { value: '0', label: 'দেখান' },
              { value: '1', label: 'লুকান' },
            ]}
          />
          <View style={{ marginBottom: 16 }}>
            <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>মুদ্রা</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
              বাংলাদেশি টাকা (৳), এই সংস্করণে স্থির। অ্যাপের ইন্টারফেস শুধু বাংলায়।
            </Text>
          </View>
        </Section>

        <Section title="হিসাব">
          <ChoiceRow
            label="ওভারড্রাফট (ব্যালেন্সের বেশি খরচ)"
            hint="বন্ধ থাকলে ব্যালেন্সের বেশি খরচ, ঋণ বা ট্রান্সফার আটকে দেওয়া হয়।"
            value={settings.allow_overdraft}
            onChange={setOverdraft}
            options={[
              { value: '0', label: 'বন্ধ' },
              { value: '1', label: 'চালু' },
            ]}
          />
          <SelectField
            label="ডিফল্ট ফান্ড"
            value={defaultFundValid ? settings.default_fund : null}
            options={funds.map((f) => ({ value: f.id, label: f.name }))}
            onChange={(v) => set('default_fund', v || '')}
            allowClear
            clearLabel="কোনোটি নয়"
            placeholder="কোনোটি নয়"
          />
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: -6, marginBottom: 16 }}>
            ডিপোজিট, খরচ ও ঋণের ফর্মে এই ফান্ড আগে থেকে নির্বাচিত থাকবে।
          </Text>
        </Section>

        <Section title="এক্সপোর্ট">
          <ChoiceRow
            label="CSV ও PDF-এর কলাম শিরোনামের ভাষা"
            value={settings.language}
            onChange={(v) => set('language', v)}
            options={[
              { value: 'bn', label: 'বাংলা' },
              { value: 'en', label: 'English' },
            ]}
          />
          <LinkRow title="CSV এক্সপোর্ট সেন্টার" sub="সব ডেটা CSV ও PDF-এ" onPress={() => router.push('/export')} />
        </Section>

        <Section title="ব্যাকআপ">
          <View style={{ marginBottom: 14 }}>
            <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>শেষ ব্যাকআপ</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 13, color: lastBackup ? colors.text : colors.expense, marginTop: 2 }}>
              {lastBackup ? formatDateTime(lastBackup.created_at, nums) : 'এখনো কোনো ব্যাকআপ নেওয়া হয়নি'}
            </Text>
          </View>
          <ChoiceRow
            label="ব্যাকআপ রিমাইন্ডার"
            hint="ব্যাকআপ পুরনো হলে ড্যাশবোর্ডে মনে করিয়ে দেবে।"
            value={String(settings.backup_reminder_days ?? '7')}
            onChange={(v) => set('backup_reminder_days', v)}
            options={[
              { value: '0', label: 'বন্ধ' },
              { value: '7', label: '৭ দিন' },
              { value: '30', label: '৩০ দিন' },
            ]}
          />
          <LinkRow title="ব্যাকআপ ও রিস্টোর" sub="ব্যাকআপ নিন বা ফিরিয়ে আনুন" onPress={() => router.push('/backup')} />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}
