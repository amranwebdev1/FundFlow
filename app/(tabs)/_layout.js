import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutDashboard, Wallet, ArrowLeftRight, Users, Menu, Plus } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';

export default function TabsLayout() {
  const { colors } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [kbOpen, setKbOpen] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKbOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKbOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const tab = (name, title, Icon) => (
    <Tabs.Screen
      name={name}
      options={{ title, tabBarIcon: ({ color, size }) => <Icon color={color} size={size} /> }}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            backgroundColor: colors.tabBar,
            borderTopColor: colors.border,
            height: 62,
            paddingBottom: 8,
          },
          tabBarLabelStyle: { fontFamily: 'NotoSansBengali_600SemiBold', fontSize: 11 },
        }}
      >
        {tab('index', 'ড্যাশবোর্ড', LayoutDashboard)}
        {tab('funds', 'ফান্ড', Wallet)}
        {tab('transactions', 'লেনদেন', ArrowLeftRight)}
        {tab('people', 'মানুষ', Users)}
        {tab('more', 'আরও', Menu)}
      </Tabs>
      {kbOpen ? null : (
        <Pressable
          onPress={() => router.push('/transactions/form')}
          accessibilityLabel="নতুন লেনদেন"
          style={{
            position: 'absolute',
            right: 16,
            bottom: 62 + insets.bottom + 14,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 6,
          }}
        >
          <Plus size={28} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}
