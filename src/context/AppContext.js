import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { getDb } from '../database/database';
import { getAllSettings, saveSetting } from '../database/repositories/settingsRepo';
import { lightColors, darkColors } from '../theme/colors';
import { formatMoney } from '../utils/money';
import { setDateFormat } from '../utils/date';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const system = useColorScheme();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        await getDb();
        const s = await getAllSettings();
        setDateFormat(s.date_format);
        setSettings(s);
      } catch (e) {
        setError(e);
      }
    })();
  }, []);

  const update = useCallback(async (key, value) => {
    await saveSetting(key, value);
    if (key === 'date_format') setDateFormat(String(value));
    setSettings((s) => ({ ...s, [key]: String(value) }));
  }, []);

  // রিস্টোরের পর সেটিংস ডাটাবেস থেকে আবার পড়া
  const reload = useCallback(async () => {
    const s = await getAllSettings();
    setDateFormat(s.date_format);
    setSettings(s);
  }, []);

  const value = useMemo(() => {
    if (!settings) return { ready: false, error };
    const mode = settings.theme === 'system' ? system : settings.theme;
    const isDark = mode === 'dark';
    const hidden = settings.hide_balances === '1';
    return {
      ready: true,
      error,
      settings,
      update,
      reload,
      isDark,
      colors: isDark ? darkColors : lightColors,
      fmt: (paisa) => formatMoney(paisa, { numerals: settings.numerals, hidden }),
    };
  }, [settings, system, error, update, reload]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
