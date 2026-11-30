import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, MessageCircle, Phone } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { toBnDigits } from '../utils/money';
import { normalizePhone, toWhatsAppNumber } from '../utils/phone';
import { toast } from '../utils/toast';

// kind: 'phone' (কল) বা 'whatsapp' (চ্যাট)
export default function ContactRow({ label, value, kind }) {
  const { colors, settings } = useApp();
  if (!value) return null;
  const shown = settings.numerals === 'bn' ? toBnDigits(value) : value;

  async function open() {
    const check = normalizePhone(value);
    if (!check.ok || !check.value) {
      toast('সংরক্ষিত নম্বরটি সঠিক নয়। সম্পাদনা করে ঠিক করুন।');
      return;
    }
    const url = kind === 'phone' ? `tel:${check.value}` : `https://wa.me/${toWhatsAppNumber(check.value)}`;
    try {
      await Linking.openURL(url);
    } catch (e) {
      toast(kind === 'phone' ? 'কল অ্যাপ খোলা যায়নি।' : 'হোয়াটসঅ্যাপ খোলা যায়নি।');
    }
  }

  async function copy() {
    try {
      await Clipboard.setStringAsync(value);
      toast('নম্বর কপি হয়েছে।');
    } catch (e) {
      toast('কপি করা যায়নি।');
    }
  }

  const Btn = ({ onPress, Icon, bg, color, label: a11y }) => (
    <Pressable
      onPress={onPress}
      accessibilityLabel={a11y}
      style={{
        width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
        backgroundColor: bg, marginLeft: 8,
      }}
    >
      <Icon size={18} color={color} />
    </Pressable>
  );

  return (
    <View
      style={{
        flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface,
        borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{label}</Text>
        <Text style={{ fontFamily: F.semi, fontSize: 16, color: colors.text, marginTop: 2 }}>{shown}</Text>
      </View>
      <Btn
        onPress={open}
        Icon={kind === 'phone' ? Phone : MessageCircle}
        bg={kind === 'phone' ? colors.repayment : '#25D366'}
        color="#fff"
        label={kind === 'phone' ? 'কল করুন' : 'হোয়াটসঅ্যাপে চ্যাট করুন'}
      />
      <Btn onPress={copy} Icon={Copy} bg={colors.background} color={colors.text} label="কপি করুন" />
    </View>
  );
}
