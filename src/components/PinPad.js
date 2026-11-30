import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { F } from '../theme/fonts';
import { toBnDigits } from '../utils/money';

// length পূর্ণ হলেই onComplete(pin) ডাকে, তারপর নিজে খালি হয়ে যায়
export default function PinPad({ length, onComplete, disabled = false, left = null }) {
  const { colors, settings } = useApp();
  const [digits, setDigits] = useState('');
  const show = (d) => (settings.numerals === 'bn' ? toBnDigits(d) : d);

  useEffect(() => {
    if (digits.length === length) {
      const pin = digits;
      const t = setTimeout(() => {
        setDigits('');
        onComplete(pin);
      }, 120);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digits, length]);

  const press = (d) => {
    if (disabled) return;
    setDigits((cur) => (cur.length < length ? cur + d : cur));
  };

  const Key = ({ children, onPress, flat }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      style={{
        width: 74, height: 74, borderRadius: 37, alignItems: 'center', justifyContent: 'center', margin: 7,
        backgroundColor: flat ? 'transparent' : colors.surface, borderWidth: flat ? 0 : 1, borderColor: colors.border,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {children}
    </Pressable>
  );

  const keyText = (t) => <Text style={{ fontFamily: F.semi, fontSize: 26, color: colors.text }}>{t}</Text>;

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', marginBottom: 24 }}>
        {Array.from({ length }).map((_, i) => (
          <View
            key={i}
            style={{
              width: 16, height: 16, borderRadius: 8, marginHorizontal: 8, borderWidth: 2, borderColor: colors.primary,
              backgroundColor: i < digits.length ? colors.primary : 'transparent',
            }}
          />
        ))}
      </View>
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']].map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row' }}>
          {row.map((d) => (
            <Key key={d} onPress={() => press(d)}>{keyText(show(d))}</Key>
          ))}
        </View>
      ))}
      <View style={{ flexDirection: 'row' }}>
        <Key flat onPress={left ? left.onPress : undefined}>{left ? left.node : null}</Key>
        <Key onPress={() => press('0')}>{keyText(show('0'))}</Key>
        <Key flat onPress={() => setDigits((c) => c.slice(0, -1))}>{keyText('⌫')}</Key>
      </View>
    </View>
  );
}
