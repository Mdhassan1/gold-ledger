import { SCHEMA_SQL } from './schema';

export const SCHEMA_VERSION = 2;

export async function migrate(db) {
  await db.exec('PRAGMA foreign_keys = ON;');
  const versionRow = await db.get('PRAGMA user_version;');
  const currentVersion = Number(versionRow?.user_version ?? 0);

  if (currentVersion >= SCHEMA_VERSION) {
    return SCHEMA_VERSION;
  }

  const existingCustomers = await db.get(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'customers'`,
  );

  if (!existingCustomers) {
    await db.exec(SCHEMA_SQL);
    await db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
    return SCHEMA_VERSION;
  }

  // Ensure any new tables/columns are added safely without dropping customer data
  await db.withTransaction(async (tx) => {
    const hasMovements = await tx.get(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'gold_movements'`,
    );
    if (!hasMovements) {
      await tx.exec(`
        CREATE TABLE IF NOT EXISTS gold_movements (
          id TEXT PRIMARY KEY NOT NULL,
          customer_id TEXT NOT NULL,
          movement_type TEXT NOT NULL CHECK (movement_type IN ('GOLD_GIVEN', 'GOLD_RETURNED')),
          mode TEXT NOT NULL CHECK (mode IN ('GRAM_ONLY', 'MONEY_TO_GRAM')),
          actual_grams_scaled INTEGER,
          percentage_bps INTEGER,
          credited_grams_scaled INTEGER NOT NULL,
          previous_balance_scaled INTEGER NOT NULL,
          new_balance_scaled INTEGER NOT NULL,
          transaction_date TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL,
          reversed_at TEXT,
          FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
        );
        CREATE INDEX IF NOT EXISTS idx_movements_customer_date ON gold_movements(customer_id, transaction_date);
      `);
    }

    const ledgerTable = await tx.get(
      `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'gold_ledger'`,
    );
    const ledgerSql = String(ledgerTable?.sql || '');
    if (ledgerSql && !ledgerSql.includes('GOLD_GIVEN')) {
      await tx.exec(`
        PRAGMA foreign_keys = OFF;
        CREATE TABLE gold_ledger_v2 (
          id TEXT PRIMARY KEY NOT NULL,
          customer_id TEXT NOT NULL,
          transaction_type TEXT NOT NULL CHECK (transaction_type IN ('OPENING', 'CONVERSION', 'REVERSAL', 'GOLD_GIVEN', 'GOLD_RETURNED')),
          reference_id TEXT,
          grams_delta_scaled INTEGER NOT NULL,
          balance_after_scaled INTEGER NOT NULL,
          transaction_date TEXT NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT
        );
        INSERT INTO gold_ledger_v2 (
          id, customer_id, transaction_type, reference_id, grams_delta_scaled, balance_after_scaled, transaction_date, created_at
        )
        SELECT id, customer_id, transaction_type, reference_id, grams_delta_scaled, balance_after_scaled, transaction_date, created_at
        FROM gold_ledger;
        DROP TABLE gold_ledger;
        ALTER TABLE gold_ledger_v2 RENAME TO gold_ledger;
        CREATE INDEX IF NOT EXISTS idx_ledger_customer ON gold_ledger(customer_id, created_at);
        PRAGMA foreign_keys = ON;
      `);
    }
  });

  await db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  return SCHEMA_VERSION;
}
