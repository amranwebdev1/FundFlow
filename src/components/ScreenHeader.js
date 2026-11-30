import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';

export default function ScreenHeader({ title, right }) {
  const { colors } = useApp();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10 }}>
      <Pressable onPress={() => router.back()} hitSlop={10} style={{ padding: 6 }}>
        <ChevronLeft size={26} color={colors.text} />
      </Pressable>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.bold, fontSize: 19, color: colors.text, marginLeft: 4 }}>
        {title}
      </Text>
      {right}
    </View>
  );
}
