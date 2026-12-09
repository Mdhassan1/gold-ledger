import { CustomInput } from '../../components/CustomInput';

export interface CustomerFormValues {
  name: string;
  phone: string;
  address: string;
  notes: string;
  openingGoldGrams?: string;
  openingAdvance?: string;
}

export const emptyCustomerForm: CustomerFormValues = {
  name: '',
  phone: '',
  address: '',
  notes: '',
  openingGoldGrams: '',
  openingAdvance: '',
};

export function CustomerForm({
  values,
  onChange,
  errors,
  showFinancial = false,
}: {
  values: CustomerFormValues;
  onChange: (next: CustomerFormValues) => void;
  errors: Record<string, string>;
  showFinancial?: boolean;
}) {
  const set = (key: keyof CustomerFormValues) => (value: string) =>
    onChange({ ...values, [key]: value });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <CustomInput
        label="Customer name"
        value={values.name}
        onChangeText={set('name')}
        error={errors.name}
        placeholder="Full name"
      />
      <CustomInput
        label="Mobile number"
        value={values.phone}
        onChangeText={set('phone')}
        error={errors.phone}
        placeholder="Optional"
        inputMode="tel"
      />
      <CustomInput
        label="Address"
        value={values.address}
        onChangeText={set('address')}
        error={errors.address}
        placeholder="Optional"
      />
      <CustomInput
        label="Notes"
        value={values.notes}
        onChangeText={set('notes')}
        error={errors.notes}
        placeholder="Optional"
        multiline
      />
      {showFinancial ? (
        <>
          <CustomInput
            label="Opening pending gold (grams)"
            value={values.openingGoldGrams || ''}
            onChangeText={set('openingGoldGrams')}
            error={errors.openingGoldGrams}
            placeholder="0.0000"
            helper="Positive if the customer owes gold. Negative if the business owes gold."
          />
          <CustomInput
            label="Opening advance (₹)"
            value={values.openingAdvance || ''}
            onChangeText={set('openingAdvance')}
            error={errors.openingAdvance}
            placeholder="0.00"
            inputMode="decimal"
            helper="Optional. Advance stays separate from income."
          />
        </>
      ) : null}
    </div>
  );
}
