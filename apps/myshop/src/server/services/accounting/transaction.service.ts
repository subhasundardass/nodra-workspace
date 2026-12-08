/**
 * Transaction Service
 *
 * Handles accounting transactions and their lifecycle.
 *
 * API:
 *
 * create(data)
 *   Creates a new draft transaction.
 *
 * get(name)
 *   Retrieves a transaction by name.
 *
 * confirm(name)
 *   Validates and confirms a transaction.
 *
 * cancel(name)
 *   Cancels a transaction.
 *
 * validate(data)
 *   Validates transaction items and debit/credit totals.
 *
 * Rules:
 * - At least two transaction items are required.
 * - Each item must have either debit or credit.
 * - Debit and credit cannot both be positive.
 * - Total debit must equal total credit before confirmation.
 */

export class TransactionService {
  /**
   * Create a draft transaction.
   */
  async create(data: any) {
    this.validate(data);

    // TODO: Create Transaction document using Nodra ORM.
    return {
      ...data,
      workflow_state: "Draft",
    };
  }

  /**
   * Get transaction by document name.
   */
  async get(name: string) {
    // TODO: Retrieve Transaction using Nodra ORM.
    return {
      name,
    };
  }

  /**
   * Validate transaction data.
   */
  validate(data: any) {
    const items = data.items ?? [];

    if (items.length < 2) {
      throw new Error("At least two transaction items are required.");
    }

    let totalDebit = 0;
    let totalCredit = 0;

    for (const item of items) {
      const debit = Number(item.debit ?? 0);
      const credit = Number(item.credit ?? 0);

      if (debit < 0 || credit < 0) {
        throw new Error("Debit and credit cannot be negative.");
      }

      if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
        throw new Error(
          "Each transaction item must have either debit or credit.",
        );
      }

      totalDebit += debit;
      totalCredit += credit;
    }

    return {
      total_debit: totalDebit,
      total_credit: totalCredit,
      difference: totalDebit - totalCredit,
    };
  }

  /**
   * Confirm a draft transaction.
   */
  async confirm(name: string) {
    // TODO:
    // 1. Load transaction.
    // 2. Ensure it is Draft.
    // 3. Validate items.
    // 4. Check debit equals credit.
    // 5. Update workflow state to Confirmed.
    throw new Error("Not implemented.");
  }

  /**
   * Cancel a transaction.
   */
  async cancel(name: string) {
    // TODO:
    // 1. Load transaction.
    // 2. Ensure it is not already Cancelled.
    // 3. Apply cancellation/reversal accounting rules.
    // 4. Update workflow state to Cancelled.
    throw new Error("Not implemented.");
  }
}

export const transactionService = new TransactionService();
