import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Database } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { getCurrentCounts, listBackups } from '../services/backupService';
import { toBnDigits } from '../utils/money';

// সেটিংসে চালু থাকলে এবং ব্যাকআপ পুরনো হলে নরম সতর্কতা। মুছে ফেললে এই খোলা অবস্থার জন্য লুকায়।
export default function BackupReminder() {
  const { colors, settings } = useApp();
  const router = useRouter();
  const [msg, setMsg] = useState(null);
  const [hidden, setHidden] = useState(false);
  const days = Number(settings.backup_reminder_days ?? 7);

  const check = useCallback(async () => {
    try {
      if (!days) return setMsg(null);
      const [counts, list] = await Promise.all([getCurrentCounts(), listBackups()]);
      if (counts.transactions + counts.funds + counts.people === 0) return setMsg(null);
      const manual = list.filter((b) => b.kind === 'manual');
      if (manual.length === 0) return setMsg('এখনো কোনো ব্যাকআপ নেওয়া হয়নি।');
      const age = Math.floor((Date.now() - new Date(manual[0].created_at).getTime()) / 86400000);
      if (age >= days) {
        const n = settings.numerals === 'bn' ? toBnDigits(age) : age;
        return setMsg(`শেষ ব্যাকআপ ${n} দিন আগে নেওয়া হয়েছে।`);
      }
      return setMsg(null);
    } catch (e) {
      return setMsg(null);
    }
  }, [days, settings.numerals]);

  useFocusEffect(
    useCallback(() => {
      check();
    }, [check])
  );

  if (!msg || hidden) return null;
  return (
    <View style={{ backgroundColor: colors.surface, borderColor: colors.outstanding, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Database size={18} color={colors.outstanding} />
        <Text style={{ flex: 1, fontFamily: F.semi, fontSize: 13, color: colors.text, marginLeft: 8 }}>{msg}</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
        <Pressable onPress={() => router.push('/backup')}>
          <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.primary }}>এখনই ব্যাকআপ নিন</Text>
        </Pressable>
        <Pressable onPress={() => setHidden(true)}>
          <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.textMuted }}>পরে</Text>
        </Pressable>
      </View>
    </View>
  );
}
