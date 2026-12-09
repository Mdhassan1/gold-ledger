export type TabName = 'Home' | 'Reports' | 'Settings';

export type StackScreenName =
  | 'CustomerDetails'
  | 'AddCustomer'
  | 'EditCustomer'
  | 'AddIncome'
  | 'IncomeHistory'
  | 'AddAdvance'
  | 'GoldConversion'
  | 'ConversionSuccess'
  | 'TransactionDetails'
  | 'CustomerGallery'
  | 'ImageViewer'
  | 'BackupRestore';

export interface RouteParams {
  customerId?: string;
  conversionId?: string;
  kind?: 'INCOME' | 'ADVANCE' | 'CONVERSION' | 'GOLD_GIVEN' | 'GOLD_RETURNED';
  id?: string;
  imageId?: string;
}

export interface StackRoute {
  name: StackScreenName;
  params?: RouteParams;
}

export interface AppNavigation {
  activeTab: TabName;
  stack: StackRoute[];
  switchTab: (tab: TabName) => void;
  navigate: (screen: StackScreenName, params?: RouteParams) => void;
  replace: (screen: StackScreenName, params?: RouteParams) => void;
  goBack: () => void;
  goHome: () => void;
}
