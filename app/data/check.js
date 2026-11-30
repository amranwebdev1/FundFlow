import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useApp } from '../../src/context/AppContext';
import { F } from '../../src/theme/fonts';
import ScreenHeader from '../../src/components/ScreenHeader';
import Button from '../../src/components/Button';
import { repairLoanStatuses, runIntegrityChecks } from '../../src/services/integrityService';
import { formatDateTime } from '../../src/utils/date';
import { toBnDigits } from '../../src/utils/money';
import { confirm } from '../../src/utils/confirm';
import { toast } from '../../src/utils/toast';

export default function IntegrityScreen() {
  const { colors, settings } = useApp();
  const num = (n) => (settings.numerals === 'bn' ? toBnDigits(n) : String(n));
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(true);

  const run = useCallback(async () => {
    setBusy(true);
    try {
      setRes(await runIntegrityChecks());
    } catch (e) {
      toast(e.message || 'যাচাই চালানো যায়নি।');
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      run();
    }, [run])
  );

  async function fix(kind) {
    if (kind !== 'loan_status') return;
    const ok = await confirm(
      'ঋণের অবস্থা ঠিক করবেন?',
      'কিস্তির হিসাব অনুযায়ী ঋণের সংরক্ষিত অবস্থা (চলমান, আংশিক বা সম্পূর্ণ ফেরত) আপডেট হবে। কোনো টাকার অঙ্ক বদলাবে না।',
      'ঠিক করুন'
    );
    if (!ok) return;
    try {
      const n = await repairLoanStatuses();
      toast(`${num(n)}টি ঋণের অবস্থা ঠিক হয়েছে।`);
      await run();
    } catch (e) {
      toast(e.message || 'ঠিক করা যায়নি।');
    }
  }

  const look = {
    ok: { glyph: '✓', color: colors.income },
    warn: { glyph: '!', color: colors.outstanding },
    fail: { glyph: '✗', color: colors.expense },
  };
  const allGood = res && res.warn === 0 && res.fail === 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="হিসাব যাচাই" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginBottom: 12 }}>
          আপনার ডেটার ওপর হিসাবের নিয়মগুলো যাচাই করা হয়। এটি শুধু পড়ে, "ঠিক করুন" না চাপলে কিছু বদলায় না।
        </Text>

        {busy && !res ? <ActivityIndicator style={{ marginTop: 30 }} size="large" color={colors.primary} /> : null}

        {res ? (
          <>
            <View style={{ backgroundColor: colors.surface, borderColor: allGood ? colors.income : res.fail ? colors.expense : colors.outstanding, borderWidth: 2, borderRadius: 16, padding: 14, marginBottom: 14 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 16, color: allGood ? colors.income : res.fail ? colors.expense : colors.outstanding }}>
                {allGood
                  ? `সব হিসাব মিলেছে (${num(res.ok)}টি যাচাই)`
                  : `${num(res.ok)}টি ঠিক • ${num(res.warn)}টি সতর্কতা • ${num(res.fail)}টি ত্রুটি`}
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                যাচাইয়ের সময়: {formatDateTime(res.at, settings.numerals)}
              </Text>
            </View>

            {res.checks.map((c) => (
              <View key={c.id} style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 8 }}>
                <View style={{ flexDirection: 'row' }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 16, color: look[c.status].color, width: 22 }}>{look[c.status].glyph}</Text>
                  <Text style={{ flex: 1, fontFamily: F.semi, fontSize: 13, color: colors.text }}>{c.title}</Text>
                </View>
                {c.detail ? (
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: look[c.status].color, marginTop: 4, marginLeft: 22 }}>{c.detail}</Text>
                ) : null}
                {c.fix ? (
                  <Button title="ঠিক করুন" variant="outline" onPress={() => fix(c.fix)} style={{ marginTop: 8, marginLeft: 22, paddingVertical: 8 }} />
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        <Button title="আবার যাচাই করুন" variant="outline" onPress={run} loading={busy} style={{ marginTop: 8 }} />
      </ScrollView>
    </SafeAreaView>
  );
}
