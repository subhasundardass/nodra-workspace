import type { MethodRegistry } from "nodra";
import { toTableName } from "nodra/core/doctype/naming";

import { getNodra } from "../nodra-app";
import { serialise } from "../http";
import { transactionService } from "../services/accounting/transaction.service";

export function registerAccountingMethods(registry: MethodRegistry): void {
  registry.register(
    "accounting.create_receipt_entry",
    async (ctx) => {
      const buyer = String(ctx.args.buyer ?? "").trim();
      const transactionDate = String(ctx.args.transaction_date ?? "").trim();
      const paymentMode = String(ctx.args.payment_mode ?? "").trim();
      const amount = Number(ctx.args.amount_received);
      const bankAccount = String(ctx.args.bank_account ?? "").trim();

      if (!buyer) throw new Error("Buyer is required.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
        throw new Error("A valid transaction date is required.");
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Amount received must be greater than zero.");
      }
      if (!["Cash", "Bank Transfer", "UPI", "Cheque", "Other"].includes(paymentMode)) {
        throw new Error("Select a valid payment mode.");
      }
      if (paymentMode !== "Cash" && !bankAccount) {
        throw new Error("Bank account is required for this payment mode.");
      }

      const app = await getNodra();
      const meta = app.registry.get("Transaction");
      if (!meta) throw new Error("Transaction DocType is not registered.");

      const cashOrBank = paymentMode === "Cash" ? "Cash in Hand" : bankAccount;
      const created = await transactionService.create(app.orm, meta, {
        transaction_date: transactionDate,
        transaction_type: "Receipt Entry",
        description: String(ctx.args.description ?? "").trim(),
        payment_mode: paymentMode,
        bank_account: paymentMode === "Cash" ? "" : bankAccount,
        payment_reference: String(ctx.args.payment_reference ?? "").trim(),
        remarks: String(ctx.args.remarks ?? "").trim(),
        items: [
          {
            account: cashOrBank,
            debit: amount,
            credit: 0,
            description: `Receipt from buyer ${buyer}`,
          },
          {
            account: "Buyer Receivable",
            party_type: "Buyer",
            party: buyer,
            debit: 0,
            credit: amount,
            description: `Receipt from buyer ${buyer}`,
          },
        ],
      });

      return serialise(created);
    },
    { requireAuth: true },
  );

  registry.register(
    "accounting.get_buyer_balance",
    async (ctx) => {
      const buyer = String(ctx.args.buyer ?? "").trim();

      if (!buyer) {
        throw new Error("Buyer is required.");
      }

      const app = await getNodra();
      const rows = await app.db.query<{ balance: string | number }>(
        `SELECT COALESCE(SUM(COALESCE(item.debit, 0) - COALESCE(item.credit, 0)), 0) AS balance
         FROM ${toTableName("TransactionItem")} AS item
         INNER JOIN ${toTableName("Transaction")} AS txn
           ON txn.name = item.parent
          AND item.parenttype = 'Transaction'
          AND item.parentfield = 'items'
         WHERE item.party_type = 'Buyer'
           AND item.party = $1
           AND txn.docstatus = 51`,
        [buyer],
      );

      const balance = Number(rows[0]?.balance ?? 0);

      return { balance: Number.isFinite(balance) ? balance : 0 };
    },
    { requireAuth: true },
  );
}
