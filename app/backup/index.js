import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { Database, FolderOpen, Share2 } from 'lucide-react-native';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import Button from '../../src/components/Button';
import {
  createBackup, deleteBackup, getCurrentCounts, listBackups, previewBackup, readBackupText, restoreFromText,
} from '../../src/services/backupService';
import { shareCsv } from '../../src/services/exportService';
import { formatDateTime } from '../../src/utils/date';
import { formatSize, readTextFromUri } from '../../src/utils/fileText';
import { toBnDigits } from '../../src/utils/money';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

const COUNT_LABELS = [
  ['funds', 'ফান্ড'], ['people', 'ব্যক্তি'], ['transactions', 'লেনদেন'],
  ['loans', 'ঋণ'], ['repayments', 'কিস্তি'], ['transfers', 'ট্রান্সফার'],
];
const KIND_LABEL = { manual: 'ম্যানুয়াল', safety: 'স্বয়ংক্রিয় সুরক্ষা (রিস্টোরের আগে)' };

export default function BackupScreen() {
  const { colors, settings, reload } = useApp();
  const router = useRouter();
  const nums = settings.numerals;
  const num = (n) => (nums === 'bn' ? toBnDigits(n) : String(n));

  const [history, setHistory] = useState([]);
  const [counts, setCounts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [pending, setPending] = useState(null);

  const load = useCallback(async () => {
    try {
      const [h, c] = await Promise.all([listBackups(), getCurrentCounts()]);
      setHistory(h);
      setCounts(c);
    } catch (e) {
      toast(e.message || 'লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function createNow() {
    setBusy('create');
    try {
      const entry = await createBackup({ kind: 'manual' });
      await load();
      toast('ব্যাকআপ তৈরি ও যাচাই হয়েছে।');
      Alert.alert(
        'ব্যাকআপ তৈরি হয়েছে',
        `ফাইলটি শুধু ফোনের ভেতরে আছে। নিরাপদ থাকতে এখনই Drive, ইমেইল বা WhatsApp-এ শেয়ার করে রাখুন।\n\n${entry.filename}`,
        [
          { text: 'পরে' },
          { text: 'শেয়ার করুন', onPress: () => share(entry) },
        ]
      );
    } catch (e) {
      Alert.alert('ব্যাকআপ ব্যর্থ', e.message || 'ব্যাকআপ তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  }

  async function share(entry) {
    try {
      await shareCsv({ uri: entry.uri, filename: entry.filename, mime: 'application/json' });
    } catch (e) {
      Alert.alert('শেয়ার ব্যর্থ', e.message || 'শেয়ার করা যায়নি।');
    }
  }

  async function removeEntry(entry) {
    const ok = await confirm('ব্যাকআপ মুছবেন?', 'এই ব্যাকআপ ফাইলটি ফোন থেকে মুছে যাবে। আপনার আসল ডেটা অক্ষত থাকবে।', 'মুছুন', true);
    if (!ok) return;
    try {
      await deleteBackup(entry.id);
      await load();
      toast('ব্যাকআপ মোছা হয়েছে।');
    } catch (e) {
      toast(e.message || 'মোছা যায়নি।');
    }
  }

  async function openPreview(text, name, size) {
    const p = await previewBackup(text, size);
    setPending({ text, name, ...p });
  }

  async function pickFile() {
    setBusy('pick');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      const text = await readTextFromUri(a.uri);
      await openPreview(text, a.name || 'নির্বাচিত ফাইল', a.size);
    } catch (e) {
      Alert.alert('ফাইল গ্রহণযোগ্য নয়', e.message || 'ফাইলটি পড়া যায়নি।');
    } finally {
      setBusy(null);
    }
  }

  async function previewEntry(entry) {
    setBusy(entry.id);
    try {
      await openPreview(await readBackupText(entry), entry.filename, entry.size);
    } catch (e) {
      Alert.alert('ফাইল গ্রহণযোগ্য নয়', e.message || 'ব্যাকআপ পড়া যায়নি।');
    } finally {
      setBusy(null);
    }
  }

  async function doRestore() {
    if (!pending || pending.same) return;
    const cur = pending.current;
    const bk = pending.meta.counts;
    const summary = COUNT_LABELS.map(([k, l]) => `${l}: ${num(cur[k])} → ${num(bk[k])}`).join('\n');
    const ok = await confirm(
      'বর্তমান সব ডেটা প্রতিস্থাপন করবেন?',
      `ব্যাকআপের তারিখ: ${formatDateTime(pending.meta.created_at, nums)}\n\nবর্তমান → ব্যাকআপ\n${summary}\n\nবর্তমান সব ডেটা মুছে ব্যাকআপের ডেটা বসবে। তার আগে বর্তমান ডেটার একটি সুরক্ষা ব্যাকআপ স্বয়ংক্রিয়ভাবে তৈরি হবে।`,
      'হ্যাঁ, রিস্টোর করুন',
      true
    );
    if (!ok) return;
    setBusy('restore');
    try {
      await restoreFromText(pending.text);
      await reload();
      setPending(null);
      await load();
      Alert.alert('রিস্টোর সম্পন্ন', 'ডেটা ব্যাকআপ থেকে ফিরিয়ে আনা হয়েছে। রিস্টোরের আগের ডেটা "স্বয়ংক্রিয় সুরক্ষা" ব্যাকআপে রাখা আছে।', [
        { text: 'ড্যাশবোর্ডে যান', onPress: () => router.replace('/') },
      ]);
    } catch (e) {
      Alert.alert('রিস্টোর হয়নি', `${e.message || 'অজানা ত্রুটি'}\n\nআপনার বর্তমান ডেটা অপরিবর্তিত আছে।`);
    } finally {
      setBusy(null);
    }
  }

  const card = { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 14 };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="ব্যাকআপ ও রিস্টোর" />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <View style={card}>
            <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text }}>সম্পূর্ণ ব্যাকআপ</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: 10 }}>
              সব ফান্ড, ব্যক্তি, লেনদেন, ঋণ, কিস্তি ও ইতিহাস একটি JSON ফাইলে। CSV শুধু দেখার জন্য, ব্যাকআপ এটিই।
            </Text>
            {counts ? (
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.text, marginBottom: 12 }}>
                বর্তমানে: {COUNT_LABELS.map(([k, l]) => `${l} ${num(counts[k])}`).join(' • ')}
              </Text>
            ) : null}
            <Button title="নতুন ব্যাকআপ তৈরি করুন" icon={Database} onPress={createNow} loading={busy === 'create'} disabled={Boolean(busy)} />
            <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 8 }}>
              ফাইলটি এনক্রিপ্টেড নয় এবং সব আর্থিক তথ্য ধরে, তাই নিরাপদ জায়গায় রাখুন। ফোনের বাইরেও একটি কপি রাখুন।
            </Text>
          </View>

          <View style={card}>
            <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text }}>ফাইল থেকে রিস্টোর</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: 10 }}>
              আগে তৈরি করা ব্যাকআপ ফাইল বেছে নিন। ফাইলটি যাচাই করে পূর্বরূপ দেখানো হবে, নিশ্চিত না করা পর্যন্ত কিছু বদলাবে না।
            </Text>
            <Button title="ব্যাকআপ ফাইল বাছুন" variant="outline" icon={FolderOpen} onPress={pickFile} loading={busy === 'pick'} disabled={Boolean(busy)} />
          </View>

          {pending ? (
            <View style={{ ...card, borderColor: pending.same ? colors.outstanding : colors.primary, borderWidth: 2 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text }}>রিস্টোরের পূর্বরূপ</Text>
              <Text numberOfLines={1} style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>{pending.name}</Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.text, marginTop: 8 }}>
                ব্যাকআপের তারিখ: {formatDateTime(pending.meta.created_at, nums)}
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.text }}>
                ফাইলের আকার: {formatSize(pending.meta.size, nums)} • ডাটাবেস সংস্করণ: {num(pending.meta.schema_version)}
              </Text>
              <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.text, marginTop: 10, marginBottom: 4 }}>বর্তমান → ব্যাকআপ</Text>
              {COUNT_LABELS.map(([k, l]) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 }}>
                  <Text style={{ fontFamily: F.regular, fontSize: 13, color: colors.textMuted }}>{l}</Text>
                  <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.text }}>
                    {num(pending.current[k])} → {num(pending.meta.counts[k])}
                  </Text>
                </View>
              ))}
              {pending.same ? (
                <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.outstanding, marginTop: 10 }}>
                  এই ব্যাকআপের ডেটা বর্তমান ডেটার সাথে হুবহু একই, তাই রিস্টোর বন্ধ রাখা হয়েছে।
                </Text>
              ) : (
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.expense, marginTop: 10 }}>
                  রিস্টোর করলে বর্তমান সব ডেটা প্রতিস্থাপিত হবে। আগে স্বয়ংক্রিয় সুরক্ষা ব্যাকআপ তৈরি হবে।
                </Text>
              )}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <Button title="বাতিল" variant="outline" style={{ flex: 1 }} onPress={() => setPending(null)} disabled={busy === 'restore'} />
                <Button title="রিস্টোর করুন" variant="danger" style={{ flex: 1 }} onPress={doRestore} loading={busy === 'restore'} disabled={pending.same} />
              </View>
            </View>
          ) : null}

          <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 8 }}>সংরক্ষিত ব্যাকআপ</Text>
          {history.length === 0 ? (
            <Text style={{ fontFamily: F.regular, color: colors.textMuted }}>এখনো কোনো ব্যাকআপ নেই।</Text>
          ) : (
            history.map((h) => (
              <View key={h.id} style={card}>
                <Text style={{ fontFamily: F.bold, fontSize: 14, color: colors.text }}>{formatDateTime(h.created_at, nums)}</Text>
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>
                  {KIND_LABEL[h.kind] || 'ম্যানুয়াল'} • {formatSize(h.size, nums)}
                </Text>
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                  {COUNT_LABELS.filter(([k]) => h.counts?.[k] != null).map(([k, l]) => `${l} ${num(h.counts[k])}`).join(' • ')}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <Button title="শেয়ার" variant="outline" icon={Share2} style={{ flex: 1, paddingVertical: 9 }} onPress={() => share(h)} disabled={Boolean(busy)} />
                  <Button title="রিস্টোর" variant="outline" style={{ flex: 1, paddingVertical: 9 }} onPress={() => previewEntry(h)} loading={busy === h.id} disabled={Boolean(busy)} />
                  <Button title="মুছুন" variant="outline" style={{ paddingVertical: 9 }} onPress={() => removeEntry(h)} disabled={Boolean(busy)} />
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
