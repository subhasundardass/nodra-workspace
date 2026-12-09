import type { MethodRegistry } from "nodra";
import { toTableName } from "nodra/core/doctype/naming";

import { getNodra } from "../nodra-app";
import { serialise } from "../http";
import { transactionService } from "../services/accounting/transaction.service";

export function registerAccountingMethods(registry: MethodRegistry): void {
  registry.register(
    "accounting.get_buyer_payment_report",
    async (ctx) => {
      const fromDate = String(ctx.args.from_date ?? "").trim();
      const toDate = String(ctx.args.to_date ?? "").trim();
      const buyer = String(ctx.args.buyer ?? "All").trim();
      const transactionType = String(ctx.args.transaction_type ?? "All").trim();
      const typeMap: Record<string, string> = {
        Invoiced: "Sales Invoice",
        Receipt: "Receipt Entry",
        "Debit Note": "Debit Note",
        "Credit Note": "Credit Note",
      };
      if (transactionType !== "All" && !typeMap[transactionType]) {
        throw new Error("Invalid transaction type.");
      }

      const app = await getNodra();
      const transactionTable = toTableName("Transaction");
      const itemTable = toTableName("TransactionItem");
      const partyTable = toTableName("Party");
      const params: unknown[] = [];
      const conditions = [
        "txn.docstatus = 51",
        "item.party_type = 'Buyer'",
        "item.party IS NOT NULL",
        "item.party <> ''",
      ];
      if (fromDate) {
        params.push(fromDate);
        conditions.push(`txn.transaction_date >= $${params.length}`);
      }
      if (toDate) {
        params.push(toDate);
        conditions.push(`txn.transaction_date <= $${params.length}`);
      }
      if (buyer && buyer !== "All") {
        params.push(buyer);
        conditions.push(`item.party = $${params.length}`);
      }
      if (transactionType !== "All") {
        params.push(typeMap[transactionType]);
        conditions.push(`txn.transaction_type = $${params.length}`);
      }

      const [rows, buyerRows] = await Promise.all([
        app.db.query<Record<string, unknown>>(
          `SELECT txn.name AS transaction, txn.transaction_date, txn.transaction_type,
                  txn.reference_name, txn.description, item.party AS buyer,
                  party.title AS buyer_title, item.debit, item.credit
           FROM ${transactionTable} AS txn
           INNER JOIN ${itemTable} AS item
             ON item.parent = txn.name
            AND item.parenttype = 'Transaction'
            AND item.parentfield = 'items'
           LEFT JOIN ${partyTable} AS party ON party.name = item.party
           WHERE ${conditions.join(" AND ")}
           ORDER BY txn.transaction_date DESC, txn.creation DESC, item.idx ASC`,
          params,
        ),
        app.db.query<{ buyer: string; buyer_title: string }>(
          `SELECT DISTINCT item.party AS buyer, party.title AS buyer_title
           FROM ${transactionTable} AS txn
           INNER JOIN ${itemTable} AS item
             ON item.parent = txn.name
            AND item.parenttype = 'Transaction'
            AND item.parentfield = 'items'
           LEFT JOIN ${partyTable} AS party ON party.name = item.party
           WHERE txn.docstatus = 51
             AND item.party_type = 'Buyer'
             AND item.party IS NOT NULL
             AND item.party <> ''
           ORDER BY party.title ASC`,
        ),
      ]);

      return {
        records: rows.map((row) => ({
          ...row,
          debit: Number(row.debit ?? 0),
          credit: Number(row.credit ?? 0),
        })),
        buyers: buyerRows,
      };
    },
    { requireAuth: true },
  );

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
