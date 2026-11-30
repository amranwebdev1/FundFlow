import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, Text, View } from 'react-native';
import { Download, FileText, Image as ImageIcon, Share2 } from 'lucide-react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import Button from './Button';
import StatementCardModal from './StatementCardModal';
import { runExport, shareCsv } from '../services/exportService';
import { runPdfExport } from '../services/pdfService';
import { buildStatementCard } from '../services/statementCardService';
import { toBnDigits } from '../utils/money';
import { toast } from '../utils/toast';

const IMAGE_OK = ['fund_ledger', 'person_ledger'];

export default function ExportButton({ dataset, opts, label = 'ডাউনলোড / শেয়ার', compact = false, disabled = false }) {
  const { colors, settings } = useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [card, setCard] = useState(null);

  async function run(kind) {
    setBusy(kind);
    try {
      if (kind === 'image') {
        const c = await buildStatementCard(dataset, opts || {}, settings.numerals);
        setOpen(false);
        setCard(c);
        return;
      }
      const res =
        kind === 'pdf'
          ? await runPdfExport(dataset, opts || {}, settings.numerals)
          : await runExport(dataset, opts || {}, settings.language);
      setOpen(false);
      const n = settings.numerals === 'bn' ? toBnDigits(res.rows) : res.rows;
      toast(`ফাইল তৈরি হয়েছে (${n}টি সারি)`);
      await new Promise((r) => setTimeout(r, 250));
      await shareCsv(res);
    } catch (e) {
      Alert.alert('ত্রুটি', e.message || 'ফাইল তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  }

  const options = [
    { kind: 'pdf', icon: FileText, title: 'PDF স্টেটমেন্ট', sub: 'সুন্দর ডিজাইনের PDF, প্রিন্ট বা শেয়ারের জন্য' },
    ...(IMAGE_OK.includes(dataset)
      ? [{ kind: 'image', icon: ImageIcon, title: 'ছবি (PNG)', sub: 'WhatsApp-এ পাঠানোর মতো সারাংশ কার্ড' }]
      : []),
    { kind: 'csv', icon: Download, title: 'CSV ফাইল', sub: 'Excel বা Google Sheets-এ খোলার জন্য' },
  ];

  return (
    <>
      <Button
        title={label}
        variant="outline"
        icon={Share2}
        onPress={() => setOpen(true)}
        disabled={disabled}
        style={compact ? { paddingVertical: 8, paddingHorizontal: 12 } : { marginVertical: 8 }}
      />

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => !busy && setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={() => !busy && setOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 28 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 17, color: colors.text, marginBottom: 4 }}>কীভাবে নেবেন?</Text>
            <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted, marginBottom: 12 }}>
              ফাইল তৈরি হলে শেয়ার মেনু খুলবে। সেখান থেকে Files, Drive, WhatsApp বা Gmail-এ সংরক্ষণ বা পাঠান।
            </Text>
            {options.map((o) => (
              <Pressable
                key={o.kind}
                onPress={() => run(o.kind)}
                disabled={Boolean(busy)}
                style={{
                  flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border,
                  borderRadius: 14, padding: 12, marginBottom: 10, opacity: busy && busy !== o.kind ? 0.5 : 1,
                }}
              >
                <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                  {busy === o.kind ? <ActivityIndicator color={colors.primary} /> : <o.icon size={20} color={colors.primary} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 15, color: colors.text }}>{o.title}</Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: colors.textMuted }}>{o.sub}</Text>
                </View>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <StatementCardModal visible={Boolean(card)} card={card} onClose={() => setCard(null)} />
    </>
  );
}
