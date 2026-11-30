import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowRightLeft, Banknote, Calendar, Check, ChevronRight, FileText, Plus, Users, Wallet } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';

const GROUPS = [
  {
    title: 'সময়ভিত্তিক',
    items: [
      { type: 'daily', title: 'দৈনিক রিপোর্ট', sub: 'আজকের জমা, খরচ ও ঋণ', icon: Calendar },
      { type: 'weekly', title: 'সাপ্তাহিক রিপোর্ট', sub: 'এই সপ্তাহের সারাংশ (শনিবার থেকে)', icon: Calendar },
      { type: 'monthly', title: 'মাসিক রিপোর্ট', sub: 'এই মাসের সারাংশ ও চার্ট', icon: Calendar },
      { type: 'yearly', title: 'বার্ষিক রিপোর্ট', sub: 'এই বছরের মাসভিত্তিক চার্ট', icon: Calendar },
      { type: 'custom', title: 'কাস্টম তারিখের রিপোর্ট', sub: 'নিজের পছন্দের সময়সীমা', icon: Calendar },
    ],
  },
  {
    title: 'বিষয়ভিত্তিক',
    items: [
      { type: 'fund', title: 'ফান্ডভিত্তিক রিপোর্ট', sub: 'প্রতিটি ফান্ডের জমা-খরচ ও ব্যালেন্স', icon: Wallet },
      { type: 'person', title: 'ব্যক্তিভিত্তিক রিপোর্ট', sub: 'জমা, ঋণ, ফেরত ও বকেয়া', icon: Users },
      { type: 'category', title: 'খরচের ক্যাটেগরি রিপোর্ট', sub: 'কোন খাতে কত খরচ', icon: FileText },
      { type: 'deposit', title: 'ডিপোজিট রিপোর্ট', sub: 'জমার তালিকা ও শীর্ষ জমাদাতা', icon: Plus },
      { type: 'transfer', title: 'ফান্ড ট্রান্সফার রিপোর্ট', sub: 'ফান্ডগুলোর মধ্যে টাকার প্রবাহ', icon: ArrowRightLeft },
    ],
  },
  {
    title: 'ঋণ',
    items: [
      { type: 'loan', title: 'ঋণ রিপোর্ট', sub: 'নির্দিষ্ট সময়ে দেওয়া ঋণ', icon: Banknote },
      { type: 'repayment', title: 'কিস্তি আদায় রিপোর্ট', sub: 'আদায় হওয়া কিস্তির তালিকা', icon: Check },
      { type: 'outstanding', title: 'বকেয়া ঋণ রিপোর্ট', sub: 'বর্তমান বকেয়া ও মেয়াদোত্তীর্ণ ঋণ', icon: Banknote },
    ],
  },
];

export default function ReportsHome() {
  const { colors } = useApp();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="রিপোর্ট" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        {GROUPS.map((g) => (
          <View key={g.title} style={{ marginBottom: 12 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 10 }}>{g.title}</Text>
            {g.items.map((it) => (
              <Pressable
                key={it.type}
                onPress={() => router.push(`/reports/${it.type}`)}
                style={{
                  flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
                  borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8,
                }}
              >
                <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                  <it.icon size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>{it.title}</Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{it.sub}</Text>
                </View>
                <ChevronRight size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
