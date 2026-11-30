import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImageIcon } from './receiptIcons';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import Button from './Button';
import { ReceiptViewer, Thumb } from './ReceiptGallery';
import { MAX_RECEIPTS, listReceipts, removeReceipt } from '../services/attachmentService';
import { confirm } from '../utils/confirm';
import { toast } from '../utils/toast';

// transactionId থাকলে (সম্পাদনা) আগে রাখা ছবিও দেখায় ও মুছতে দেয়।
// নতুন বাছা ছবিগুলো pending-এ থাকে এবং সংরক্ষণের সময় ফর্ম সেগুলো যোগ করে।
export default function ReceiptPicker({ transactionId, pending, onPendingChange }) {
  const { colors } = useApp();
  const [saved, setSaved] = useState([]);
  const [viewer, setViewer] = useState(null);

  const loadSaved = useCallback(async () => {
    if (!transactionId) return;
    try {
      setSaved(await listReceipts(transactionId));
    } catch (e) {
      setSaved([]);
    }
  }, [transactionId]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  const total = saved.length + pending.length;
  const full = total >= MAX_RECEIPTS;

  function take(result) {
    if (result.canceled || !result.assets?.length) return;
    const a = result.assets[0];
    onPendingChange([...pending, { uri: a.uri, mime: a.mimeType || 'image/jpeg' }]);
  }

  async function fromCamera() {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return toast('ক্যামেরার অনুমতি দেওয়া হয়নি।');
      return take(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 }));
    } catch (e) {
      return toast(e.message || 'ক্যামেরা খোলা যায়নি।');
    }
  }

  async function fromGallery() {
    try {
      return take(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.5, allowsMultipleSelection: false }));
    } catch (e) {
      return toast(e.message || 'গ্যালারি খোলা যায়নি।');
    }
  }

  async function dropSaved(r) {
    const ok = await confirm('ছবি মুছবেন?', 'এই রশিদের ছবিটি মুছে যাবে।', 'মুছুন', true);
    if (!ok) return;
    try {
      await removeReceipt(r.id);
      await loadSaved();
    } catch (e) {
      toast(e.message || 'মোছা যায়নি।');
    }
  }

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text, marginBottom: 8 }}>রশিদের ছবি (ঐচ্ছিক)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {saved.map((r) => (
          <Thumb key={r.id} uri={r.uri} onPress={setViewer} onRemove={() => dropSaved(r)} />
        ))}
        {pending.map((p, i) => (
          <Thumb key={p.uri} uri={p.uri} onPress={setViewer} onRemove={() => onPendingChange(pending.filter((_, j) => j !== i))} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="ক্যামেরা" variant="outline" icon={Camera} onPress={fromCamera} disabled={full} style={{ flex: 1, paddingVertical: 10 }} />
        <Button title="গ্যালারি" variant="outline" icon={ImageIcon} onPress={fromGallery} disabled={full} style={{ flex: 1, paddingVertical: 10 }} />
      </View>
      <Text style={{ fontFamily: F.regular, fontSize: 11, color: colors.textMuted, marginTop: 6 }}>
        সর্বোচ্চ ৩টি। ছবি শুধু এই ফোনে থাকে, ব্যাকআপ ফাইলে যায় না।
      </Text>
      <ReceiptViewer uri={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}
