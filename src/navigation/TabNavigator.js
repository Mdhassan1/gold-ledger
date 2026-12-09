import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { CustomerNavigator } from './CustomerNavigator';
import { ReportsScreen } from '../modules/reports/ReportsScreen';
import { TransactionDetailsScreen } from '../modules/transactions/TransactionDetailsScreen';
import { SettingsScreen } from '../modules/settings/SettingsScreen';
import { BackupRestoreScreen } from '../modules/backup/BackupRestoreScreen';

const Tab = createBottomTabNavigator();
const ReportsStack = createNativeStackNavigator();
const SettingsStack = createNativeStackNavigator();

function ReportsNavigator() {
  return (
    <ReportsStack.Navigator screenOptions={{ headerShown: false }}>
      <ReportsStack.Screen name="ReportsHome" component={ReportsScreen} />
      <ReportsStack.Screen name="TransactionDetails" component={TransactionDetailsScreen} />
    </ReportsStack.Navigator>
  );
}

function SettingsNavigator() {
  return (
    <SettingsStack.Navigator screenOptions={{ headerShown: false }}>
      <SettingsStack.Screen name="SettingsHome" component={SettingsScreen} />
      <SettingsStack.Screen name="BackupRestore" component={BackupRestoreScreen} />
    </SettingsStack.Navigator>
  );
}

function shouldHideTabBar(route, rootName) {
  const focused = getFocusedRouteNameFromRoute(route) ?? rootName;
  return focused !== rootName;
}

export function TabNavigator() {
  const { theme } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarIcon: ({ focused, color, size }) => {
          let name = 'people-outline';
          if (route.name === 'CustomersTab') {
            name = focused ? 'people' : 'people-outline';
          } else if (route.name === 'ReportsTab') {
            name = focused ? 'bar-chart' : 'bar-chart-outline';
          } else if (route.name === 'SettingsTab') {
            name = focused ? 'settings' : 'settings-outline';
          }
          return <Ionicons name={name} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="CustomersTab"
        component={CustomerNavigator}
        options={({ route }) => ({
          title: 'Customers',
          tabBarStyle: shouldHideTabBar(route, 'Home')
            ? { display: 'none' }
            : {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.border,
                borderTopWidth: 1,
                height: 62,
                paddingBottom: 8,
                paddingTop: 6,
              },
        })}
      />
      <Tab.Screen
        name="ReportsTab"
        component={ReportsNavigator}
        options={({ route }) => ({
          title: 'Reports',
          tabBarStyle: shouldHideTabBar(route, 'ReportsHome')
            ? { display: 'none' }
            : {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.border,
                borderTopWidth: 1,
                height: 62,
                paddingBottom: 8,
                paddingTop: 6,
              },
        })}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsNavigator}
        options={({ route }) => ({
          title: 'Settings',
          tabBarStyle: shouldHideTabBar(route, 'SettingsHome')
            ? { display: 'none' }
            : {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.border,
                borderTopWidth: 1,
                height: 62,
                paddingBottom: 8,
                paddingTop: 6,
              },
        })}
      />
    </Tab.Navigator>
  );
}
