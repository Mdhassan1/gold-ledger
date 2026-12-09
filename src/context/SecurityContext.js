import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  changePin,
  clearPin,
  getSecurityState,
  setBiometricEnabled,
  setLockTimeout,
  setPin,
  verifyPin,
} from '../services/settingsService';

const SecurityContext = createContext(null);

const TIMEOUT_MS = {
  immediate: 0,
  '60': 60 * 1000,
  '300': 5 * 60 * 1000,
  '900': 15 * 60 * 1000,
  session: null,
};

export function SecurityProvider({ children, ready = true }) {
  const [security, setSecurity] = useState({
    hasPin: false,
    timeout: 'immediate',
    biometricEnabled: false,
  });
  const [locked, setLocked] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const backgroundAtRef = useRef(null);
  const initialCheckedRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!ready) return;
    const [state, hasHardware, enrolled] = await Promise.all([
      getSecurityState(),
      LocalAuthentication.hasHardwareAsync().catch(() => false),
      LocalAuthentication.isEnrolledAsync().catch(() => false),
    ]);
    setSecurity(state);
    setBiometricAvailable(Boolean(hasHardware && enrolled));
    if (!initialCheckedRef.current) {
      initialCheckedRef.current = true;
      if (state.hasPin) {
        setLocked(true);
      }
    }
  }, [ready]);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        if (!backgroundAtRef.current) {
          backgroundAtRef.current = Date.now();
        }
      } else if (nextState === 'active') {
        const leftAt = backgroundAtRef.current;
        backgroundAtRef.current = null;
        if (security.hasPin && leftAt) {
          const threshold = TIMEOUT_MS[security.timeout];
          if (threshold !== null && threshold !== undefined && Date.now() - leftAt >= threshold) {
            setLocked(true);
          }
        }
      }
    });
    return () => subscription.remove();
  }, [security.hasPin, security.timeout]);

  const unlockWithPin = useCallback(async (pin) => {
    const ok = await verifyPin(pin);
    if (ok) {
      setLocked(false);
    }
    return ok;
  }, []);

  const unlockWithBiometric = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock GoldLedger',
      cancelLabel: 'Use PIN',
    });
    if (result.success) {
      setLocked(false);
      return true;
    }
    return false;
  }, []);

  const value = {
    security,
    locked,
    biometricAvailable,
    refresh,
    lockNow: () => {
      if (security.hasPin) setLocked(true);
    },
    unlockWithPin,
    unlockWithBiometric,
    enablePin: async (pin) => {
      await setPin(pin);
      await refresh();
    },
    updatePin: async (currentPin, nextPin) => {
      await changePin(currentPin, nextPin);
      await refresh();
    },
    disablePin: async (pin) => {
      await clearPin(pin);
      setLocked(false);
      await refresh();
    },
    updateTimeout: async (timeout) => {
      await setLockTimeout(timeout);
      await refresh();
    },
    toggleBiometric: async (enabled) => {
      await setBiometricEnabled(enabled);
      await refresh();
    },
  };

  return <SecurityContext.Provider value={value}>{children}</SecurityContext.Provider>;
}

export function useSecurity() {
  return useContext(SecurityContext);
}
