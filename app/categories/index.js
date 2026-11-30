import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import QuickAdd from '../../src/components/QuickAdd';
import Button from '../../src/components/Button';
import {
  addCategory, deleteCategory, listCategoriesAdmin, renameCategory, setCategoryStatus,
} from '../../src/services/categoryService';
import { toBnDigits } from '../../src/utils/money';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

export default function CategoriesScreen() {
  const { colors, fmt, settings } = useApp();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState(null);
  const [renaming, setRenaming] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems(await listCategoriesAdmin());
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

  function optionsFor(c) {
    const opts = [];
    if (!c.is_default) opts.push({ key: 'rename', label: 'নাম বদলান' });
    opts.push({ key: 'status', label: c.status === 'active' ? 'আর্কাইভ করুন (নতুন খরচে আর আসবে না)' : 'আবার সক্রিয় করুন' });
    if (!c.is_default && c.n === 0) opts.push({ key: 'delete', label: 'মুছুন', danger: true });
    return opts;
  }

  async function run(key) {
    const c = sheet;
    setSheet(null);
    if (key === 'rename') {
      setRenaming({ id: c.id, name: c.name_bn });
      return;
    }
    try {
      if (key === 'status') {
        const archiving = c.status === 'active';
        const ok = await confirm(
          archiving ? 'ক্যাটেগরি আর্কাইভ করবেন?' : 'ক্যাটেগরি সক্রিয় করবেন?',
          archiving ? 'আগের লেনদেনে এটি থাকবে, কিন্তু নতুন খরচে বাছাই করা যাবে না।' : 'নতুন খরচে আবার বাছাই করা যাবে।',
          archiving ? 'আর্কাইভ' : 'সক্রিয় করুন'
        );
        if (!ok) return;
        await setCategoryStatus(c.id, archiving ? 'archived' : 'active');
        toast(archiving ? 'আর্কাইভ হয়েছে।' : 'সক্রিয় হয়েছে।');
      } else if (key === 'delete') {
        const ok = await confirm('ক্যাটেগরি মুছবেন?', 'এটি আর ফেরানো যাবে না।', 'মুছুন', true);
        if (!ok) return;
        await deleteCategory(c.id);
        toast('মোছা হয়েছে।');
      }
      await load();
    } catch (e) {
      toast(e.message || 'ব্যর্থ হয়েছে।');
    }
  }

  async function saveRename() {
    try {
      await renameCategory(renaming.id, renaming.name);
      setRenaming(null);
      await load();
      toast('নাম বদলানো হয়েছে।');
    } catch (e) {
      toast(e.message || 'নাম বদলানো যায়নি।');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="ক্যাটেগরি" />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>নতুন খরচের ক্যাটেগরি</Text>
          <QuickAdd
            placeholder="যেমন: উপহার"
            onAdd={async (name) => {
              await addCategory(name);
              await load();
              toast('ক্যাটেগরি যোগ হয়েছে।');
            }}
          />
          <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 8, marginBottom: 16 }}>
            ডিফল্ট ক্যাটেগরির নাম বদলানো বা মোছা যায় না। ব্যবহৃত ক্যাটেগরি মোছা যায় না, শুধু আর্কাইভ হয়।
          </Text>

          {items.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setSheet(c)}
              style={{
                backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14,
                padding: 12, marginBottom: 8, opacity: c.status === 'archived' ? 0.6 : 1,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ flex: 1, fontFamily: F.bold, fontSize: 15, color: colors.text }}>{c.name_bn}</Text>
                {c.is_default ? <Text style={{ fontFamily: F.semi, fontSize: 11, color: colors.textMuted }}>ডিফল্ট</Text> : null}
                {c.status === 'archived' ? <Text style={{ fontFamily: F.semi, fontSize: 11, color: colors.outstanding, marginLeft: 8 }}>আর্কাইভড</Text> : null}
              </View>
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                {c.n > 0 ? `${num(c.n)}টি লেনদেন • মোট ${fmt(c.total)}` : 'এখনো ব্যবহার হয়নি'}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Modal visible={Boolean(sheet)} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={() => setSheet(null)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 17, color: colors.text, marginBottom: 8 }}>{sheet?.name_bn}</Text>
            {sheet ? optionsFor(sheet).map((o) => (
              <Pressable key={o.key} onPress={() => run(o.key)} style={{ paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ fontFamily: F.semi, fontSize: 15, color: o.danger ? colors.expense : colors.text }}>{o.label}</Text>
              </Pressable>
            )) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={Boolean(renaming)} transparent animationType="fade" onRequestClose={() => setRenaming(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 18, padding: 16 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 17, color: colors.text, marginBottom: 10 }}>নাম বদলান</Text>
            <TextInput
              value={renaming?.name || ''}
              onChangeText={(v) => setRenaming((r) => ({ ...r, name: v }))}
              maxLength={40}
              autoFocus
              style={{ fontFamily: F.regular, fontSize: 15, color: colors.text, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
              <Button title="বাতিল" variant="outline" style={{ flex: 1 }} onPress={() => setRenaming(null)} />
              <Button title="সংরক্ষণ" style={{ flex: 1 }} onPress={saveRename} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
