import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { ExternalLink } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { OWNER_NAME, OWNER_ROLE, PORTFOLIO_LABEL } from '../constants/profile';
import { openPortfolio, portfolioHref } from './WelcomeScreen';

export default function DeveloperCard() {
  const { colors } = useApp();
  const href = portfolioHref();
  return (
    <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: '#FBBF24', overflow: 'hidden' }}>
        <Image source={require('../../assets/profile.jpg')} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      </View>
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 15, color: colors.text }}>{OWNER_NAME || 'নির্মাতা'}</Text>
        {OWNER_ROLE ? <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{OWNER_ROLE}</Text> : null}
        {href ? (
          <Pressable onPress={openPortfolio} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <ExternalLink size={14} color={colors.primary} />
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.primary, marginLeft: 6 }}>{PORTFOLIO_LABEL}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
