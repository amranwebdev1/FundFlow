import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  NotoSansBengali_400Regular,
  NotoSansBengali_600SemiBold,
  NotoSansBengali_700Bold,
} from '@expo-google-fonts/noto-sans-bengali';
import { AppProvider, useApp } from '../src/context/AppContext';
import { LockProvider } from '../src/context/LockContext';
import LockOverlay from '../src/components/LockOverlay';
import WelcomeScreen from '../src/components/WelcomeScreen';

// অপ্রত্যাশিত ক্র্যাশে বন্ধুত্বপূর্ণ বার্তা। ডেটা ডাটাবেসে নিরাপদ থাকে।
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('FundFlow ত্রুটি:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={{ flex: 1, backgroundColor: '#F3F4F6', justifyContent: 'center', padding: 24 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: '#0F172A' }}>কিছু একটা ভুল হয়েছে</Text>
        <Text style={{ fontSize: 14, color: '#475569', marginTop: 8 }}>
          আপনার ডেটা ফোনে নিরাপদ আছে। আবার চেষ্টা করুন। সমস্যা থাকলে অ্যাপ বন্ধ করে খুলুন।
        </Text>
        <Text style={{ fontSize: 12, color: '#94A3B8', marginTop: 12 }}>{String(this.state.error?.message || this.state.error)}</Text>
        <Pressable
          onPress={() => this.setState({ error: null })}
          style={{ marginTop: 20, backgroundColor: '#047857', borderRadius: 12, paddingVertical: 13, alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 15 }}>আবার চেষ্টা করুন</Text>
        </Pressable>
      </View>
    );
  }
}

function Gate() {
  const app = useApp();
  const [fontsLoaded] = useFonts({
    NotoSansBengali_400Regular,
    NotoSansBengali_600SemiBold,
    NotoSansBengali_700Bold,
  });

  if (app.error) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Text style={{ fontSize: 16, color: '#DC2626' }}>
          ডাটাবেস চালু করা যায়নি: {String(app.error.message || app.error)}
        </Text>
      </View>
    );
  }
  if (!app.ready || !fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#047857" />
      </View>
    );
  }
  if (app.settings?.onboarded !== '1') {
    return <WelcomeScreen onDone={() => app.update('onboarded', '1').catch(() => {})} />;
  }
  return (
    <LockProvider>
      <StatusBar style={app.isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Stack screenOptions={{ headerShown: false }} />
      </KeyboardAvoidingView>
      <LockOverlay />
    </LockProvider>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <Gate />
      </AppProvider>
    </ErrorBoundary>
  );
}
