import React, { useCallback, useState } from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { listReceipts } from '../services/attachmentService';

export function ReceiptViewer({ uri, onClose }) {
  return (
    <Modal visible={Boolean(uri)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center' }}>
        {uri ? <Image source={{ uri }} style={{ width: '100%', height: '82%' }} resizeMode="contain" /> : null}
        <Text style={{ fontFamily: F.regular, color: '#ffffffaa', textAlign: 'center', marginTop: 10 }}>বন্ধ করতে যেকোনো জায়গায় চাপুন</Text>
      </Pressable>
    </Modal>
  );
}

export function Thumb({ uri, onPress, onRemove }) {
  const { colors } = useApp();
  const [bad, setBad] = useState(false);
  return (
    <View style={{ marginRight: 10, marginBottom: 10 }}>
      <Pressable
        onPress={() => !bad && onPress && onPress(uri)}
        style={{ width: 86, height: 86, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
      >
        {bad ? (
          <Text style={{ fontFamily: F.regular, fontSize: 10, color: colors.textMuted, textAlign: 'center', padding: 4 }}>ছবি পাওয়া যায়নি</Text>
        ) : (
          <Image source={{ uri }} style={{ width: '100%', height: '100%' }} onError={() => setBad(true)} />
        )}
      </Pressable>
      {onRemove ? (
        <Pressable
          onPress={onRemove}
          hitSlop={8}
          style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.expense, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: '#fff', fontSize: 14, lineHeight: 16 }}>×</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// লেনদেনের বিস্তারিতে শুধু দেখার জন্য
export default function ReceiptGallery({ transactionId }) {
  const { colors } = useApp();
  const [items, setItems] = useState([]);
  const [viewer, setViewer] = useState(null);

  useFocusEffect(
    useCallback(() => {
      listReceipts(transactionId).then(setItems).catch(() => setItems([]));
    }, [transactionId])
  );

  if (items.length === 0) return null;
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 16, color: colors.text, marginBottom: 10 }}>রশিদের ছবি</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {items.map((r) => (
          <Thumb key={r.id} uri={r.uri} onPress={setViewer} />
        ))}
      </View>
      <ReceiptViewer uri={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}
