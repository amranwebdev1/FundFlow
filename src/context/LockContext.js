import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { getSecurityState } from '../services/securityService';

const LockContext = createContext(null);

export function LockProvider({ children }) {
  const [sec, setSec] = useState(null);
  const [locked, setLocked] = useState(false);
  const secRef = useRef(null);
  const bgAt = useRef(null);
  const authBusy = useRef(false);
  secRef.current = sec;

  const refresh = useCallback(async () => {
    const s = await getSecurityState();
    setSec(s);
    if (!s.pinEnabled) setLocked(false);
    return s;
  }, []);

  useEffect(() => {
    (async () => {
      let s;
      try {
        s = await getSecurityState();
      } catch (e) {
        s = { pinEnabled: false, pinLength: 4, bioEnabled: false, delaySec: 30 };
      }
      setSec(s);
      setLocked(s.pinEnabled);
    })();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        if (!authBusy.current) bgAt.current = Date.now();
      } else if (state === 'active') {
        const t = bgAt.current;
        bgAt.current = null;
        const s = secRef.current;
        if (t && s?.pinEnabled && Date.now() - t >= s.delaySec * 1000) setLocked(true);
      }
    });
    return () => sub.remove();
  }, []);

  if (!sec) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#047857" />
      </View>
    );
  }

  const value = {
    sec,
    locked,
    refresh,
    unlock: () => setLocked(false),
    lockNow: () => {
      if (secRef.current?.pinEnabled) setLocked(true);
    },
    setAuthBusy: (b) => {
      authBusy.current = b;
    },
  };
  return <LockContext.Provider value={value}>{children}</LockContext.Provider>;
}

export const useLock = () => useContext(LockContext);
