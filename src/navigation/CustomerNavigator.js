import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { HomeScreen } from '../modules/customers/HomeScreen';
import { AddCustomerScreen } from '../modules/customers/AddCustomerScreen';
import { EditCustomerScreen } from '../modules/customers/EditCustomerScreen';
import { CustomerDetailsScreen } from '../modules/customers/CustomerDetailsScreen';
import { AddIncomeScreen } from '../modules/income/AddIncomeScreen';
import { IncomeHistoryScreen } from '../modules/income/IncomeHistoryScreen';
import { AddAdvanceScreen } from '../modules/advance/AddAdvanceScreen';
import { GoldConversionScreen } from '../modules/conversion/GoldConversionScreen';
import { ConversionSuccessScreen } from '../modules/conversion/ConversionSuccessScreen';
import { TransactionDetailsScreen } from '../modules/transactions/TransactionDetailsScreen';
import { CustomerGalleryScreen } from '../modules/gallery/CustomerGalleryScreen';
import { ImageViewerScreen } from '../modules/gallery/ImageViewerScreen';

const Stack = createNativeStackNavigator();

export function CustomerNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="AddCustomer" component={AddCustomerScreen} />
      <Stack.Screen name="CustomerDetails" component={CustomerDetailsScreen} />
      <Stack.Screen name="EditCustomer" component={EditCustomerScreen} />
      <Stack.Screen name="AddIncome" component={AddIncomeScreen} />
      <Stack.Screen name="IncomeHistory" component={IncomeHistoryScreen} />
      <Stack.Screen name="AddAdvance" component={AddAdvanceScreen} />
      <Stack.Screen name="GoldConversion" component={GoldConversionScreen} />
      <Stack.Screen name="ConversionSuccess" component={ConversionSuccessScreen} />
      <Stack.Screen name="TransactionDetails" component={TransactionDetailsScreen} />
      <Stack.Screen name="CustomerGallery" component={CustomerGalleryScreen} />
      <Stack.Screen name="ImageViewer" component={ImageViewerScreen} />
    </Stack.Navigator>
  );
}
