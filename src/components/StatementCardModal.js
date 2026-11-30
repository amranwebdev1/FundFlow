import React, { useRef, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { Share2 } from 'lucide-react-native';
import { F } from '../theme/fonts';
import Button from './Button';
import { shareCsv } from '../services/exportService';
import { fileSize } from '../utils/fileCheck';
import { localIso } from '../utils/date';
import { toast } from '../utils/toast';

export default function StatementCardModal({ visible, card, onClose }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!uri || (await fileSize(uri)) === 0) throw new Error('ছবি তৈরি করা যায়নি।');
      await shareCsv({ uri, filename: `fundflow_${localIso().replace(/[-:T]/g, '')}.png`, mime: 'image/png' });
    } catch (e) {
      toast(e.message || 'ছবি শেয়ার করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  if (!card) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center' }}>
        <ScrollView contentContainerStyle={{ alignItems: 'center', paddingVertical: 24 }}>
          {/* এই অংশটিই ছবি হয়ে যায়: সবসময় হালকা রঙের, থিম নির্বিশেষে */}
          <View ref={ref} collapsable={false} style={{ width: 360, backgroundColor: '#F3F4F6', padding: 12 }}>
            <View style={{ backgroundColor: '#fff', borderRadius: 20, overflow: 'hidden' }}>
              <View style={{ backgroundColor: '#047857', padding: 18 }}>
                <Text style={{ fontFamily: F.semi, fontSize: 11, color: '#ffffffcc', letterSpacing: 1 }}>FUNDFLOW</Text>
                <Text style={{ fontFamily: F.bold, fontSize: 22, color: '#fff', marginTop: 4 }}>{card.title}</Text>
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: '#ffffffcc' }}>{card.subtitle}</Text>
                <Text style={{ fontFamily: F.regular, fontSize: 12, color: '#ffffffcc', marginTop: 14 }}>{card.headline.label}</Text>
                <Text style={{ fontFamily: F.bold, fontSize: 32, color: '#fff' }}>{card.headline.value}</Text>
              </View>

              <View style={{ padding: 14 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                  {card.stats.map((s) => (
                    <View key={s.label} style={{ width: '48.5%', backgroundColor: '#F8FAFC', borderRadius: 12, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E2E8F0' }}>
                      <Text style={{ fontFamily: F.regular, fontSize: 11, color: '#64748B' }}>{s.label}</Text>
                      <Text style={{ fontFamily: F.bold, fontSize: 15, color: s.color, marginTop: 2 }}>{s.value}</Text>
                    </View>
                  ))}
                </View>

                {card.rows.length > 0 ? (
                  <>
                    <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#0F172A', marginTop: 8, marginBottom: 6 }}>সাম্প্রতিক এন্ট্রি</Text>
                    {card.rows.map((r, i) => (
                      <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: i === card.rows.length - 1 ? 0 : 1, borderBottomColor: '#E2E8F0' }}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text numberOfLines={1} style={{ fontFamily: F.semi, fontSize: 13, color: '#0F172A' }}>{r.title}</Text>
                          <Text numberOfLines={1} style={{ fontFamily: F.regular, fontSize: 10, color: '#64748B' }}>{r.sub}</Text>
                        </View>
                        <Text style={{ fontFamily: F.bold, fontSize: 13, color: r.color }}>{r.amount}</Text>
                      </View>
                    ))}
                  </>
                ) : (
                  <Text style={{ fontFamily: F.regular, fontSize: 12, color: '#64748B', marginTop: 6 }}>এখনো কোনো এন্ট্রি নেই।</Text>
                )}
              </View>
              <Text style={{ fontFamily: F.regular, fontSize: 10, color: '#94A3B8', textAlign: 'center', paddingBottom: 12 }}>{card.footer}</Text>
            </View>
          </View>

          <View style={{ width: 360, paddingHorizontal: 12, marginTop: 14 }}>
            <Button title="ছবি শেয়ার করুন" icon={Share2} onPress={share} loading={busy} />
            <Button title="বন্ধ করুন" variant="outline" onPress={onClose} style={{ marginTop: 10, backgroundColor: '#fff' }} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
