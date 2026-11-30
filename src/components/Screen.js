import React from 'react';
import { ScrollView, Text, View, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';

export default function Screen({ title, children, refreshing = false, onRefresh }) {
  const { colors } = useApp();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
        }
      >
        <Text
          style={{
            fontFamily: 'NotoSansBengali_700Bold',
            fontSize: 24,
            color: colors.text,
            marginBottom: 16,
          }}
        >
          {title}
        </Text>
        <View>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
