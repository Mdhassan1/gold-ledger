const { useTestDatabase, resetTestState, createMemoryFileStore } = require('./testDb');
const { openMemoryDatabase } = require('../src/database/nodeAdapter');
const { migrate } = require('../src/database/migrations');
const { setDatabase } = require('../src/database/connection');
const { setFileStore } = require('../src/services/fileStore');
const { createCustomer, getCustomer } = require('../src/services/customerService');
const {
  addGoldGiven,
  addGoldReturned,
  reverseGoldMovement,
  getCustomerGoldMovementTotals,
} = require('../src/services/goldMovementService');
const { recordDirectPaymentAndConvert, reverseConversion } = require('../src/services/conversionService');
const { getGoldBalance, getTimeline, reconstructBalance } = require('../src/services/ledgerService');
const { buildBackupPayload, restoreBackupPayload } = require('../src/services/backupService');
const { todayISODate, addDays } = require('../src/utils/dateUtils');

describe('GoldLedger Mode A (Gram Only) and Mode B (Money to Gram)', () => {
  beforeEach(async () => {
    await useTestDatabase();
  });

  afterEach(() => {
    resetTestState();
  });

  test('Mode A calculates credited grams independently over 7 days and deducts returned gold cleanly', async () => {
    const customer = await createCustomer({
      name: 'Mode A Customer',
      openingGoldGrams: '0',
      openingAdvance: '0',
    });

    const today = todayISODate();
    const days = [
      { actual: '100', expectedCredited: 700000 },
      { actual: '50', expectedCredited: 350000 },
      { actual: '36', expectedCredited: 252000 },
      { actual: '9', expectedCredited: 63000 },
      { actual: '11', expectedCredited: 77000 },
      { actual: '17', expectedCredited: 119000 },
      { actual: '8', expectedCredited: 56000 },
    ];

    let running = 0;
    for (let i = 0; i < days.length; i += 1) {
      const entry = days[i];
      const movement = await addGoldGiven({
        customerId: customer.id,
        mode: 'GRAM_ONLY',
        actualGrams: entry.actual,
        percentage: '70',
        transactionDate: addDays(today, i - days.length),
      });
      expect(movement.credited_grams_scaled).toBe(entry.expectedCredited);
      running += entry.expectedCredited;
      expect(movement.new_balance_scaled).toBe(running);
    }

    // 70 + 35 + 25.2 + 6.3 + 7.7 + 11.9 + 5.6 = 161.7 g -> 1617000
    expect(await getGoldBalance(customer.id)).toBe(1617000);

    const returned = await addGoldReturned({
      customerId: customer.id,
      returnedGrams: '50',
      transactionDate: today,
      notes: 'Partial gram settlement',
    });
    expect(returned.credited_grams_scaled).toBe(500000);
    expect(returned.new_balance_scaled).toBe(1117000);

    const totals = await getCustomerGoldMovementTotals(customer.id);
    expect(totals.actualGivenScaled).toBe(2310000);
    expect(totals.creditedGivenScaled).toBe(1617000);
    expect(totals.returnedScaled).toBe(500000);

    const recon = await reconstructBalance(customer.id);
    expect(recon.consistent).toBe(true);
    expect(recon.latest).toBe(1117000);

    // Reverse the returned gold entry and verify balance restores
    await reverseGoldMovement(returned.id);
    expect(await getGoldBalance(customer.id)).toBe(1617000);
  });

  test('Mode A decimal deduction example: 118.961 g - 50 g = 68.961 g', async () => {
    const customer = await createCustomer({
      name: 'Precision Customer',
      openingGoldGrams: '118.961',
      openingAdvance: '0',
    });

    const ret = await addGoldReturned({
      customerId: customer.id,
      returnedGrams: '50',
      transactionDate: todayISODate(),
    });
    expect(ret.new_balance_scaled).toBe(689610);
    expect(await getGoldBalance(customer.id)).toBe(689610);
  });

  test('Mode B records gold given and converts partial payments at independent rates without altering earlier payments', async () => {
    const customer = await createCustomer({
      name: 'Mode B Customer',
      openingGoldGrams: '0',
      openingAdvance: '0',
    });

    const today = todayISODate();
    const given = await addGoldGiven({
      customerId: customer.id,
      mode: 'MONEY_TO_GRAM',
      actualGrams: '51',
      percentage: '70',
      transactionDate: addDays(today, -3),
    });
    expect(given.credited_grams_scaled).toBe(357000); // 35.7 g

    const p1 = await recordDirectPaymentAndConvert({
      customerId: customer.id,
      amount: '10000',
      ratePerGram: '5000',
      paymentDate: addDays(today, -2),
      paymentMethod: 'CASH',
    });
    expect(p1.conversion.converted_grams_scaled).toBe(20000); // 2.0000 g
    expect(p1.conversion.new_balance_scaled).toBe(337000); // 33.7 g

    const p2 = await recordDirectPaymentAndConvert({
      customerId: customer.id,
      amount: '6000',
      ratePerGram: '6000',
      paymentDate: addDays(today, -1),
      paymentMethod: 'UPI',
    });
    expect(p2.conversion.converted_grams_scaled).toBe(10000); // 1.0000 g
    expect(p2.conversion.new_balance_scaled).toBe(327000); // 32.7 g

    const p3 = await recordDirectPaymentAndConvert({
      customerId: customer.id,
      amount: '4000',
      ratePerGram: '4000',
      paymentDate: today,
      paymentMethod: 'BANK_TRANSFER',
    });
    expect(p3.conversion.converted_grams_scaled).toBe(10000); // 1.0000 g
    expect(p3.conversion.new_balance_scaled).toBe(317000); // 31.7 g

    // Earlier conversion rate & grams remain unchanged
    const timeline = await getTimeline(customer.id);
    const convs = timeline.filter((t) => t.kind === 'CONVERSION');
    expect(convs).toHaveLength(3);
    expect(convs.find((c) => c.id === p1.conversion.id).rate_paise_per_gram).toBe(500000);
    expect(convs.find((c) => c.id === p1.conversion.id).grams_scaled).toBe(20000);

    // Reversing p2 restores 1.0000 g and keeps p1 & p3 intact
    await reverseConversion(p2.conversion.id);
    expect(await getGoldBalance(customer.id)).toBe(327000);
  });

  test('SQLite v1 to v2 migration preserves pre-existing customers and ledger rows while enabling gold_movements', async () => {
    const db = await openMemoryDatabase();
    // Simulate v1 schema and existing data before upgrade
    await db.exec(`
      CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, '2026-01-01T00:00:00.000Z');
      CREATE TABLE customers (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        phone TEXT,
        normalized_phone TEXT,
        address TEXT,
        notes TEXT,
        opening_gold_grams INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_archived INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE gold_conversions (
        id TEXT PRIMARY KEY NOT NULL,
        customer_id TEXT NOT NULL REFERENCES customers(id),
        previous_balance_scaled INTEGER NOT NULL,
        income_amount_paise INTEGER NOT NULL CHECK (income_amount_paise >= 0),
        advance_amount_paise INTEGER NOT NULL CHECK (advance_amount_paise >= 0),
        total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise > 0),
        gold_rate_paise_per_gram INTEGER NOT NULL CHECK (gold_rate_paise_per_gram > 0),
        converted_grams_scaled INTEGER NOT NULL CHECK (converted_grams_scaled > 0),
        new_balance_scaled INTEGER NOT NULL,
        conversion_date TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        reversed_at TEXT
      );
      CREATE TABLE income_transactions (
        id TEXT PRIMARY KEY NOT NULL,
        customer_id TEXT NOT NULL REFERENCES customers(id),
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        payment_date TEXT NOT NULL,
        payment_method TEXT NOT NULL,
        notes TEXT,
        conversion_status TEXT NOT NULL CHECK (conversion_status IN ('UNCONVERTED', 'CONVERTED')),
        conversion_id TEXT REFERENCES gold_conversions(id),
        created_at TEXT NOT NULL
      );
      CREATE TABLE advance_transactions (
        id TEXT PRIMARY KEY NOT NULL,
        customer_id TEXT NOT NULL REFERENCES customers(id),
        transaction_type TEXT NOT NULL CHECK (transaction_type IN ('DEPOSIT', 'CONSUMPTION', 'REVERSAL')),
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        transaction_date TEXT NOT NULL,
        conversion_id TEXT REFERENCES gold_conversions(id),
        payment_method TEXT,
        notes TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE gold_ledger (
        id TEXT PRIMARY KEY NOT NULL,
        customer_id TEXT NOT NULL REFERENCES customers(id),
        transaction_type TEXT NOT NULL CHECK (transaction_type IN ('OPENING', 'CONVERSION', 'ADJUSTMENT', 'REVERSAL')),
        reference_id TEXT,
        grams_delta_scaled INTEGER NOT NULL,
        balance_after_scaled INTEGER NOT NULL,
        transaction_date TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE customer_images (
        id TEXT PRIMARY KEY NOT NULL,
        customer_id TEXT NOT NULL REFERENCES customers(id),
        image_name TEXT NOT NULL,
        image_date TEXT NOT NULL,
        local_uri TEXT NOT NULL,
        mime_type TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT,
        updated_at TEXT NOT NULL
      );
      INSERT INTO customers (id, name, opening_gold_grams, created_at, updated_at, is_archived)
      VALUES ('legacy-cust', 'Legacy Shop', 50000, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', 0);
      INSERT INTO gold_ledger (id, customer_id, transaction_type, reference_id, grams_delta_scaled, balance_after_scaled, transaction_date, created_at)
      VALUES ('legacy-led', 'legacy-cust', 'OPENING', 'legacy-cust', 50000, 50000, '2026-01-01', '2026-01-01T00:00:00.000Z');
    `);

    await migrate(db);
    setDatabase(db);
    setFileStore(createMemoryFileStore());

    const migratedCustomer = await getCustomer('legacy-cust');
    expect(migratedCustomer.name).toBe('Legacy Shop');
    expect(migratedCustomer.gold_balance_scaled).toBe(50000);

    const added = await addGoldGiven({
      customerId: 'legacy-cust',
      mode: 'GRAM_ONLY',
      actualGrams: '10',
      percentage: '70',
      transactionDate: todayISODate(),
    });
    expect(added.new_balance_scaled).toBe(120000); // 5g + 7g = 12g
  });

  test('backup and restore preserves gold_movements alongside existing tables', async () => {
    const customer = await createCustomer({ name: 'Backup Mode', openingGoldGrams: '0', openingAdvance: '0' });
    await addGoldGiven({
      customerId: customer.id,
      mode: 'GRAM_ONLY',
      actualGrams: '20',
      percentage: '70',
      transactionDate: todayISODate(),
    });
    const payload = await buildBackupPayload();
    expect(payload.tables.gold_movements).toHaveLength(1);

    await createCustomer({ name: 'Extra', openingGoldGrams: '1', openingAdvance: '0' });
    await restoreBackupPayload(payload);
    expect(await getGoldBalance(customer.id)).toBe(140000);
    const totals = await getCustomerGoldMovementTotals(customer.id);
    expect(totals.creditedGivenScaled).toBe(140000);
  });
});
