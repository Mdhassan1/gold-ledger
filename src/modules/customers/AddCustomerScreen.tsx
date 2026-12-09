import { useState } from 'react';
import { Screen } from '../../components/Screen';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ConfirmationDialog } from '../../components/ConfirmationDialog';
import { CustomerForm, CustomerFormValues, emptyCustomerForm } from './CustomerForm';
import { createCustomer } from '../../services/customerService';
import { isAppError, userMessage } from '../../utils/errors';
import { AppNavigation } from '../../navigation/types';

export function AddCustomerScreen({ navigation }: { navigation: AppNavigation }) {
  const [values, setValues] = useState<CustomerFormValues>(emptyCustomerForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [duplicate, setDuplicate] = useState<string | null>(null);

  const save = async (confirmDuplicate = false) => {
    setSaving(true);
    setErrors({});
    try {
      const customer = await createCustomer({ ...values, confirmDuplicate });
      if (!customer?.id) {
        setErrors({ name: 'The customer could not be saved. Please try again.' });
        return;
      }
      navigation.replace('CustomerDetails', { customerId: customer.id });
    } catch (error) {
      if (isAppError(error) && (error as { code?: string }).code === 'DUPLICATE_PHONE') {
        setDuplicate((error as Error).message);
      } else if (isAppError(error)) {
        const code = (error as { code?: string }).code;
        const field =
          code === 'INVALID_GRAMS'
            ? 'openingGoldGrams'
            : code === 'INVALID_AMOUNT'
              ? 'openingAdvance'
              : 'name';
        setErrors({ [field]: (error as Error).message });
      } else {
        setErrors({ name: userMessage(error) });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title="Add customer"
      onBack={navigation.goBack}
      footer={<PrimaryButton label="Save customer" onPress={() => save(false)} loading={saving} />}
    >
      <CustomerForm values={values} onChange={setValues} errors={errors} showFinancial />
      <ConfirmationDialog
        visible={Boolean(duplicate)}
        title="Similar mobile number"
        message={duplicate}
        confirmLabel="Save anyway"
        onCancel={() => setDuplicate(null)}
        onConfirm={() => {
          setDuplicate(null);
          void save(true);
        }}
      />
    </Screen>
  );
}
