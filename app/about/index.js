import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import DeveloperCard from '../../src/components/DeveloperCard';
import Button from '../../src/components/Button';
import { getSchemaVersion } from '../../src/database/database';
import { toBnDigits } from '../../src/utils/money';

const FEATURES = [
  'একাধিক ফান্ড, ডিপোজিট ও খরচ, প্রতিটি ফান্ডের লেজার',
  'ব্যক্তি ব্যবস্থাপনা ও ব্যক্তিগত লেজার',
  'ঋণ, কিস্তি আদায় ও বকেয়ার হিসাব',
  'ফান্ড ট্রান্সফার (আয়-ব্যয়ে ধরা হয় না)',
  'রিপোর্ট ও চার্ট',
  'CSV, PDF ও ছবি এক্সপোর্ট',
  'সম্পূর্ণ ব্যাকআপ ও রিস্টোর',
  'পিন লক ও বায়োমেট্রিক',
];

export default function AboutScreen() {
  const { colors, settings, update } = useApp();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));
  const [schema, setSchema] = useState(null);

  useEffect(() => {
    getSchemaVersion().then(setSchema).catch(() => setSchema(null));
  }, []);

  const version = Constants.expoConfig?.version || '1.0.0';
  const sdk = Constants.expoConfig?.sdkVersion;
  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14 };
  const row = (label, value) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
      <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: F.semi, color: colors.text }}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="অ্যাপ সম্পর্কে" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', marginVertical: 16 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 34, color: '#fff' }}>৳</Text>
          </View>
          <Text style={{ fontFamily: F.bold, fontSize: 26, color: colors.text, marginTop: 10 }}>FundFlow</Text>
          <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 4 }}>
            ফান্ড, ঋণ ও হিসাবের অফলাইন ব্যবস্থাপনা অ্যাপ
          </Text>
        </View>

        <View style={card}>
          {row('অ্যাপের সংস্করণ', num(version))}
          {row('ডাটাবেস সংস্করণ', schema == null ? '—' : num(schema))}
          {sdk ? row('Expo SDK', num(sdk)) : null}
        </View>

        <View style={card}>
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: colors.text, marginBottom: 8 }}>যা যা আছে</Text>
          {FEATURES.map((f) => (
            <Text key={f} style={{ fontFamily: F.regular, fontSize: 13, color: colors.text, paddingVertical: 2 }}>• {f}</Text>
          ))}
        </View>

        <View style={card}>
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: colors.text, marginBottom: 8 }}>গোপনীয়তা</Text>
          <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.text }}>
            আপনার সব তথ্য শুধু এই ফোনের ভেতরে সংরক্ষিত। কোনো সার্ভার, ক্লাউড বা অ্যাকাউন্ট নেই, মূল কাজে ইন্টারনেটও লাগে না। আপনি নিজে ব্যাকআপ বা ফাইল শেয়ার না করলে কিছুই ফোনের বাইরে যায় না।
          </Text>
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 8 }}>
            ব্যাকআপ ফাইল এনক্রিপ্টেড নয় এবং সব আর্থিক তথ্য ধরে, তাই নিরাপদ জায়গায় রাখুন। পিন লক সাধারণ ব্যবহারকারীর হাত থেকে রক্ষার জন্য।
          </Text>
        </View>
        <DeveloperCard />
        <Button title="স্বাগত পেজ আবার দেখুন" variant="outline" onPress={() => update('onboarded', '0')} />
      </ScrollView>
    </SafeAreaView>
  );
}
