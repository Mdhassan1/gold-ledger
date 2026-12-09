import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { openAppDatabase } from './src/database/database';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';
import { SecurityProvider, useSecurity } from './src/context/SecurityContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { LockScreen } from './src/modules/settings/LockScreen';
import { LoadingState } from './src/components/LoadingState';
import { ErrorState } from './src/components/ErrorState';
import { userMessage } from './src/utils/errors';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppShell({ ready, dbError, onRetry }) {
  const { theme } = useTheme();
  const security = useSecurity();

  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      {dbError ? (
        <ErrorState message={userMessage(dbError)} onRetry={onRetry} />
      ) : !ready ? (
        <LoadingState label="Opening GoldLedger" />
      ) : security?.locked ? (
        <LockScreen />
      ) : (
        <RootNavigator />
      )}
    </>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [dbError, setDbError] = useState(null);

  const boot = useCallback(async () => {
    setDbError(null);
    try {
      await openAppDatabase();
      setReady(true);
    } catch (error) {
      setDbError(error);
    } finally {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider ready={ready}>
          <SecurityProvider ready={ready}>
            <AppShell ready={ready} dbError={dbError} onRetry={boot} />
          </SecurityProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
