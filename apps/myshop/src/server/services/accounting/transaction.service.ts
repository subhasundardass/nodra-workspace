import { Transaction } from "../../../../doctypes/transaction/transaction";
import type { DocTypeDefinition } from "nodra/core/doctype/schema";
import type { ORM } from "nodra/orm/crud";

type TransactionData = Record<string, unknown> & {
  items?: Array<Record<string, unknown>>;
};

export class TransactionService {
  async create(orm: ORM, meta: DocTypeDefinition, data: TransactionData) {
    const totals = this.validate(data);
    if (Math.abs(totals.difference) > 0.01) {
      throw new Error(
        `Transaction is not balanced. Difference: ${totals.difference.toFixed(2)}.`,
      );
    }

    const transaction = new Transaction(meta, {
      ...data,
      total_debit: totals.total_debit,
      total_credit: totals.total_credit,
      difference: 0,
      workflow_state: "Draft",
      docstatus: 0,
    });

    return orm.transaction(async (tx) => {
      const inserted = await tx.insert(transaction);
      return tx.transition(inserted, "Confirm");
    });
  }

  async get(orm: ORM, name: string) {
    const transaction = await orm.getDoc("Transaction", name);
    if (!transaction) throw new Error(`Transaction ${name} not found.`);
    return transaction;
  }

  validate(data: TransactionData) {
    const items = data.items ?? [];
    if (items.length < 2) {
      throw new Error("At least two transaction items are required.");
    }

    let total_debit = 0;
    let total_credit = 0;
    for (const item of items) {
      const debit = Number(item.debit ?? 0);
      const credit = Number(item.credit ?? 0);
      if (
        !Number.isFinite(debit) ||
        !Number.isFinite(credit) ||
        debit < 0 ||
        credit < 0
      ) {
        throw new Error("Debit and credit must be valid non-negative amounts.");
      }
      if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
        throw new Error(
          "Each transaction item must have either debit or credit.",
        );
      }
      if (!String(item.account ?? "").trim()) {
        throw new Error("Each transaction item must have an account.");
      }
      total_debit += debit;
      total_credit += credit;
    }

    return {
      total_debit,
      total_credit,
      difference: total_debit - total_credit,
    };
  }

  async confirm(orm: ORM, name: string) {
    const transaction = await this.get(orm, name);
    return orm.transition(transaction, "Confirm");
  }

  async cancel(orm: ORM, name: string) {
    const transaction = await this.get(orm, name);
    return orm.transition(transaction, "Cancel");
  }
}

export const transactionService = new TransactionService();
