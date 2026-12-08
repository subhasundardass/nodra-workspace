import type { MethodRegistry } from "nodra";
import { toTableName } from "nodra/core/doctype/naming";

import { getNodra } from "../nodra-app";

export function registerAccountingMethods(registry: MethodRegistry): void {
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
