import { useEffect, useMemo, useState } from 'react';
import { Home, PieChart, Settings } from 'lucide-react';
import { initWebStore } from './database/webStore';
import { getThemeMode, ThemeMode } from './services/settingsService';
import { ThemeProvider, useTheme } from './theme/ThemeProvider';
import { AppNavigation, RouteParams, StackRoute, StackScreenName, TabName } from './navigation/types';
import { HomeScreen } from './modules/customers/HomeScreen';
import { ReportsScreen } from './modules/reports/ReportsScreen';
import { SettingsScreen } from './modules/settings/SettingsScreen';
import { CustomerDetailsScreen } from './modules/customers/CustomerDetailsScreen';
import { AddCustomerScreen } from './modules/customers/AddCustomerScreen';
import { EditCustomerScreen } from './modules/customers/EditCustomerScreen';
import { AddIncomeScreen } from './modules/income/AddIncomeScreen';
import { IncomeHistoryScreen } from './modules/income/IncomeHistoryScreen';
import { AddAdvanceScreen } from './modules/advance/AddAdvanceScreen';
import { GoldConversionScreen } from './modules/conversion/GoldConversionScreen';
import { ConversionSuccessScreen } from './modules/conversion/ConversionSuccessScreen';
import { TransactionDetailsScreen } from './modules/transactions/TransactionDetailsScreen';
import { CustomerGalleryScreen } from './modules/gallery/CustomerGalleryScreen';
import { ImageViewerScreen } from './modules/gallery/ImageViewerScreen';
import { BackupRestoreScreen } from './modules/backup/BackupRestoreScreen';

function AppShell() {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<TabName>('Home');
  const [stack, setStack] = useState<StackRoute[]>([]);

  const navigation = useMemo<AppNavigation>(
    () => ({
      activeTab,
      stack,
      switchTab: (tab) => {
        setActiveTab(tab);
        setStack([]);
      },
      navigate: (name: StackScreenName, params?: RouteParams) => {
        setStack((prev) => [...prev, { name, params }]);
      },
      replace: (name: StackScreenName, params?: RouteParams) => {
        setStack((prev) => [...prev.slice(0, -1), { name, params }]);
      },
      goBack: () => {
        setStack((prev) => prev.slice(0, -1));
      },
      goHome: () => {
        setStack([]);
        setActiveTab('Home');
      },
    }),
    [activeTab, stack],
  );

  const currentRoute = stack.length > 0 ? stack[stack.length - 1] : null;

  const renderStackScreen = (route: StackRoute) => {
    const params = route.params || {};
    switch (route.name) {
      case 'CustomerDetails':
        return <CustomerDetailsScreen customerId={params.customerId} navigation={navigation} />;
      case 'AddCustomer':
        return <AddCustomerScreen navigation={navigation} />;
      case 'EditCustomer':
        return <EditCustomerScreen customerId={params.customerId} navigation={navigation} />;
      case 'AddIncome':
        return <AddIncomeScreen customerId={params.customerId} navigation={navigation} />;
      case 'IncomeHistory':
        return <IncomeHistoryScreen customerId={params.customerId} navigation={navigation} />;
      case 'AddAdvance':
        return <AddAdvanceScreen customerId={params.customerId} navigation={navigation} />;
      case 'GoldConversion':
        return <GoldConversionScreen customerId={params.customerId} navigation={navigation} />;
      case 'ConversionSuccess':
        return (
          <ConversionSuccessScreen
            customerId={params.customerId}
            conversionId={params.conversionId}
            navigation={navigation}
          />
        );
      case 'TransactionDetails':
        return <TransactionDetailsScreen kind={params.kind} id={params.id} navigation={navigation} />;
      case 'CustomerGallery':
        return <CustomerGalleryScreen customerId={params.customerId} navigation={navigation} />;
      case 'ImageViewer':
        return (
          <ImageViewerScreen
            customerId={params.customerId}
            imageId={params.imageId}
            navigation={navigation}
          />
        );
      case 'BackupRestore':
        return <BackupRestoreScreen navigation={navigation} />;
    }
  };

  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        backgroundColor: theme.colors.background,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 540,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: theme.colors.background,
          borderLeft: `1px solid ${theme.colors.border}`,
          borderRight: `1px solid ${theme.colors.border}`,
          overflow: 'hidden',
        }}
      >
        <main style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          {currentRoute ? (
            renderStackScreen(currentRoute)
          ) : activeTab === 'Home' ? (
            <HomeScreen navigation={navigation} />
          ) : activeTab === 'Reports' ? (
            <ReportsScreen navigation={navigation} />
          ) : (
            <SettingsScreen navigation={navigation} />
          )}
        </main>

        {!currentRoute ? (
          <nav
            aria-label="Primary navigation"
            style={{
              height: 64,
              backgroundColor: theme.colors.surface,
              borderTop: `1px solid ${theme.colors.border}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              flexShrink: 0,
            }}
          >
            {(
              [
                { id: 'Home', label: 'Home', Icon: Home },
                { id: 'Reports', label: 'Reports', Icon: PieChart },
                { id: 'Settings', label: 'Settings', Icon: Settings },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              const color = active ? theme.colors.accent : theme.colors.textMuted;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigation.switchTab(id)}
                  style={{
                    flex: 1,
                    height: '100%',
                    background: 'none',
                    border: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    color,
                  }}
                >
                  <Icon size={20} />
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{label}</span>
                </button>
              );
            })}
          </nav>
        ) : null}
      </div>
    </div>
  );
}

export default function App() {
  const [initialMode, setInitialMode] = useState<ThemeMode | null>(null);

  useEffect(() => {
    initWebStore();
    void getThemeMode().then((mode) => setInitialMode(mode));
  }, []);

  if (!initialMode) return null;

  return (
    <ThemeProvider initialMode={initialMode}>
      <AppShell />
    </ThemeProvider>
  );
}
