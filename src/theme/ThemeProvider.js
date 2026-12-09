import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import * as SystemUI from 'expo-system-ui';
import { lightTheme } from './lightTheme';
import { darkTheme } from './darkTheme';
import { getThemeMode, setThemeMode } from '../services/settingsService';

const ThemeContext = createContext({
  theme: lightTheme,
  mode: 'light',
  setMode: async () => {},
});

export function ThemeProvider({ children, ready = true }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState('light');

  useEffect(() => {
    if (!ready) return;
    let active = true;
    getThemeMode()
      .then((saved) => {
        if (active && saved) setModeState(saved);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ready]);

  const effective = mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const theme = effective === 'dark' ? darkTheme : lightTheme;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {});
    if (Platform.OS === 'android') {
      NavigationBar.setButtonStyleAsync(effective === 'dark' ? 'light' : 'dark').catch(() => {});
    }
  }, [effective, theme.colors.background]);

  const setMode = useCallback(async (nextMode) => {
    const saved = await setThemeMode(nextMode);
    setModeState(saved);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, mode, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
