import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowRightLeft, Banknote, ChevronRight, Database, Download, FileText, Settings, Shield, Tag, HardDrive, Info } from 'lucide-react-native';
import Screen from '../../src/components/Screen';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';

function MenuItem({ icon: Icon, title, subtitle, onPress }) {
  const { colors } = useApp();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
        borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10,
      }}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Icon size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.semi, fontSize: 15, color: colors.text }}>{title}</Text>
        {subtitle ? <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={20} color={colors.textMuted} />
    </Pressable>
  );
}

export default function More() {
  const router = useRouter();
  return (
    <Screen title="আরও">
      <MenuItem icon={Banknote} title="ঋণ ব্যবস্থাপনা" subtitle="ঋণের তালিকা, নতুন ঋণ ও বকেয়া" onPress={() => router.push('/loans')} />
      <MenuItem icon={ArrowRightLeft} title="ফান্ড ট্রান্সফার" subtitle="এক ফান্ড থেকে আরেক ফান্ডে টাকা সরান" onPress={() => router.push('/transfers')} />
      <MenuItem icon={FileText} title="রিপোর্ট" subtitle="দৈনিক, মাসিক, ফান্ড, ব্যক্তি ও ঋণের রিপোর্ট" onPress={() => router.push('/reports')} />
      <MenuItem icon={Download} title="CSV এক্সপোর্ট" subtitle="সব ডেটা CSV ও PDF ফাইলে এক্সপোর্ট ও শেয়ার" onPress={() => router.push('/export')} />
      <MenuItem icon={Database} title="ব্যাকআপ ও রিস্টোর" subtitle="সম্পূর্ণ ডেটার ব্যাকআপ নিন বা ফিরিয়ে আনুন" onPress={() => router.push('/backup')} />
      <MenuItem icon={Tag} title="ক্যাটেগরি" subtitle="খরচের ক্যাটেগরি যোগ, বদল ও আর্কাইভ" onPress={() => router.push('/categories')} />
      <MenuItem icon={Shield} title="নিরাপত্তা ও লক" subtitle="পিন লক, বায়োমেট্রিক ও অটো-লক" onPress={() => router.push('/security')} />
      <MenuItem icon={Settings} title="সেটিংস" subtitle="থিম, সংখ্যা, তারিখ, ডিফল্ট ফান্ড ও আরও" onPress={() => router.push('/settings')} />
      <MenuItem icon={HardDrive} title="ডেটা ব্যবস্থাপনা" subtitle="ডেটার সংখ্যা, ব্যাকআপ ও সব ডেটা মোছা" onPress={() => router.push('/data')} />
      <MenuItem icon={Info} title="অ্যাপ সম্পর্কে" subtitle="সংস্করণ ও গোপনীয়তা" onPress={() => router.push('/about')} />
    </Screen>
  );
}
