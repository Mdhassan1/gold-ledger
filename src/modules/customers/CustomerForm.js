import React from 'react';
import { View } from 'react-native';
import { CustomInput } from '../../components/CustomInput';

export const emptyCustomerForm = {
  name: '',
  phone: '',
  address: '',
  notes: '',
  openingGoldGrams: '',
  openingAdvance: '',
};

export function CustomerForm({ values, onChange, errors = {}, showFinancial = false }) {
  const set = (key) => (value) => onChange({ ...values, [key]: value });

  return (
    <View style={{ gap: 14 }}>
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
            keyboardType="numbers-and-punctuation"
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
    </View>
  );
}
