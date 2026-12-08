import type { Pool } from "pg";

const accounts = [
  // Assets
  ["Assets", "Assets", null, true],
  ["Current Assets", "Assets", "Assets", true],
  ["Cash in Hand", "Assets", "Current Assets", false],
  ["Bank Accounts", "Assets", "Current Assets", true],
  ["Buyer Receivable", "Assets", "Current Assets", false],
  ["Supplier Advances", "Assets", "Current Assets", false],
  ["Broker Receivable", "Assets", "Current Assets", false],

  // Liabilities
  ["Liabilities", "Liability", null, true],
  ["Current Liabilities", "Liability", "Liabilities", true],
  ["Supplier Payable", "Liability", "Current Liabilities", false],
  ["Broker Payable", "Liability", "Current Liabilities", false],
  ["Duties and Taxes", "Liability", "Current Liabilities", false],

  // Equity
  ["Equity", "Equity", null, true],
  ["Owner's Capital", "Equity", "Equity", false],
  ["Retained Earnings", "Equity", "Equity", false],

  // Income
  ["Income", "Income", null, true],
  ["Sales Income", "Income", "Income", false],
  ["Other Income", "Income", "Income", false],

  // Expenses
  ["Expenses", "Expense", null, true],
  ["Direct Expenses", "Expense", "Expenses", true],
  ["Purchase Expenses", "Expense", "Direct Expenses", false],
  ["Freight and Transportation", "Expense", "Direct Expenses", false],
  ["Indirect Expenses", "Expense", "Expenses", true],
  ["Rent", "Expense", "Indirect Expenses", false],
  ["Salary and Wages", "Expense", "Indirect Expenses", false],
  ["Office Expenses", "Expense", "Indirect Expenses", false],
] as const;

export async function seedAccounts(pool: Pool): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (const [accountName, accountType, parentAccount, isGroup] of accounts) {
      await client.query(
        `
        INSERT INTO tab_account (
          name,
          account_name,
          account_type,
          parent_account,
          is_group,
          is_active
        )
        SELECT
          $1::varchar,
          $1::varchar,
          $2::varchar,
          $3::varchar,
          $4::boolean,
          TRUE
        WHERE NOT EXISTS (
          SELECT 1
          FROM tab_account
          WHERE name = $1::varchar
        )
        `,
        [accountName, accountType, parentAccount, isGroup],
      );
    }

    await client.query("COMMIT");

    console.log(`Successfully seeded ${accounts.length} accounts.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
