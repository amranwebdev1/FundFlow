import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, Database, ExternalLink, Shield, WifiOff } from 'lucide-react-native';
import { F } from '../theme/fonts';
import { OWNER_NAME, OWNER_ROLE, PORTFOLIO_LABEL, PORTFOLIO_URL, SLOGAN, SUBLINE } from '../constants/profile';
import { toast } from '../utils/toast';

const CHIPS = [
  { icon: WifiOff, label: '১০০% অফলাইন' },
  { icon: Shield, label: 'পিন সুরক্ষা' },
  { icon: Database, label: 'নিজস্ব ব্যাকআপ' },
];

export function portfolioHref() {
  const u = String(PORTFOLIO_URL || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

export function openPortfolio() {
  const href = portfolioHref();
  if (!href) return;
  Linking.openURL(href).catch(() => toast('লিংক খোলা যায়নি। ইন্টারনেট ও ব্রাউজার আছে কিনা দেখুন।'));
}

export default function WelcomeScreen({ onDone }) {
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(28)).current;
  const pop = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 6, useNativeDriver: true }),
    ]).start();
  }, [fade, rise, pop]);

  const href = portfolioHref();

  return (
    <LinearGradient colors={['#064E3B', '#047857', '#0F172A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
      <StatusBar style="light" />
      <View style={{ position: 'absolute', top: -90, right: -70, width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.07)' }} />
      <View style={{ position: 'absolute', top: 220, left: -110, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(251,191,36,0.07)' }} />
      <View style={{ position: 'absolute', bottom: -120, right: -90, width: 320, height: 320, borderRadius: 160, backgroundColor: 'rgba(255,255,255,0.05)' }} />

      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 20, paddingVertical: 6, paddingHorizontal: 12 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FBBF24', alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#0F172A' }}>৳</Text>
            </View>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: '#fff' }}>FundFlow</Text>
          </View>
          <Pressable onPress={onDone} hitSlop={12} style={{ borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 20, paddingVertical: 7, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: '#fff' }}>স্কিপ</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }} showsVerticalScrollIndicator={false}>
          <Animated.View style={{ alignItems: 'center', opacity: fade, transform: [{ translateY: rise }] }}>
            <Animated.View
              style={{
                width: 184, height: 184, borderRadius: 92, borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)',
                alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop }],
              }}
            >
              <View style={{ width: 164, height: 164, borderRadius: 82, borderWidth: 4, borderColor: '#FBBF24', overflow: 'hidden', backgroundColor: '#0F172A', elevation: 12 }}>
                <Image source={require('../../assets/profile.jpg')} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              </View>
            </Animated.View>

            {OWNER_NAME ? <Text style={{ fontFamily: F.bold, fontSize: 20, color: '#fff', marginTop: 16 }}>{OWNER_NAME}</Text> : null}
            {OWNER_ROLE ? <Text style={{ fontFamily: F.regular, fontSize: 13, color: '#FBBF24', marginTop: 2 }}>{OWNER_ROLE}</Text> : null}

            <Text style={{ fontFamily: F.bold, fontSize: 30, lineHeight: 42, color: '#fff', textAlign: 'center', marginTop: 22 }}>{SLOGAN}</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 14, lineHeight: 22, color: 'rgba(255,255,255,0.8)', textAlign: 'center', marginTop: 10 }}>{SUBLINE}</Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 18 }}>
              {CHIPS.map((c) => (
                <View key={c.label} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 16, paddingVertical: 6, paddingHorizontal: 11, margin: 4 }}>
                  <c.icon size={14} color="#FBBF24" />
                  <Text style={{ fontFamily: F.semi, fontSize: 12, color: '#fff', marginLeft: 6 }}>{c.label}</Text>
                </View>
              ))}
            </View>

            {href ? (
              <Pressable
                onPress={openPortfolio}
                style={{ flexDirection: 'row', alignItems: 'center', marginTop: 26, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', backgroundColor: 'rgba(255,255,255,0.12)', paddingVertical: 13, paddingHorizontal: 22 }}
              >
                <ExternalLink size={18} color="#fff" />
                <Text style={{ fontFamily: F.semi, fontSize: 15, color: '#fff', marginLeft: 10 }}>{PORTFOLIO_LABEL}</Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </ScrollView>

        <View style={{ paddingHorizontal: 24, paddingBottom: 20 }}>
          <Pressable onPress={onDone} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 15 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 16, color: '#047857' }}>অ্যাপ শুরু করুন</Text>
            <ArrowRight size={20} color="#047857" style={{ marginLeft: 8 }} />
          </Pressable>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}
