import type { MethodRegistry } from "nodra";
import { toTableName } from "nodra/core/doctype/naming";

import { getNodra } from "../nodra-app";
import { serialise } from "../http";
import { transactionService } from "../services/accounting/transaction.service";

export function registerAccountingMethods(registry: MethodRegistry): void {
  registry.register(
    "accounting.get_buyer_ledger_statement",
    async (ctx) => {
      const buyer = String(ctx.args.buyer ?? "").trim();
      const fromDate = String(ctx.args.from_date ?? "").trim();
      const toDate = String(ctx.args.to_date ?? "").trim();
      const app = await getNodra();
      const buyerRows = await app.db.query<{ buyer: string; buyer_title: string }>(
        `SELECT DISTINCT item.party AS buyer, party.title AS buyer_title
         FROM ${toTableName("Transaction")} AS txn
         INNER JOIN ${toTableName("TransactionItem")} AS item
           ON item.parent = txn.name AND item.parenttype = 'Transaction' AND item.parentfield = 'items'
         LEFT JOIN ${toTableName("Party")} AS party ON party.name = item.party
         WHERE txn.docstatus = 51 AND item.party_type = 'Buyer'
           AND item.party IS NOT NULL AND item.party <> ''
         ORDER BY party.title ASC`,
      );
      if (!buyer) return { records: [], buyers: buyerRows, openingBalance: 0 };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        throw new Error("Select a valid From Date and To Date.");
      }
      if (fromDate > toDate) throw new Error("From Date cannot be greater than To Date.");
      const transactionTable = toTableName("Transaction");
      const itemTable = toTableName("TransactionItem");
      const [openingRows, rows] = await Promise.all([
        app.db.query<{ balance: number | string }>(
          `SELECT COALESCE(SUM(COALESCE(item.debit, 0) - COALESCE(item.credit, 0)), 0) AS balance
           FROM ${transactionTable} AS txn
           INNER JOIN ${itemTable} AS item
             ON item.parent = txn.name AND item.parenttype = 'Transaction' AND item.parentfield = 'items'
           WHERE txn.docstatus = 51 AND item.party_type = 'Buyer' AND item.party = $1
             AND txn.transaction_date < $2`, [buyer, fromDate]),
        app.db.query<Record<string, unknown>>(
          `SELECT txn.name AS transaction, txn.transaction_date,
                  COALESCE(NULLIF(txn.reference_name, ''), txn.name) AS reference,
                  COALESCE(NULLIF(txn.description, ''), item.description, '') AS description,
                  item.debit, item.credit
           FROM ${transactionTable} AS txn
           INNER JOIN ${itemTable} AS item
             ON item.parent = txn.name AND item.parenttype = 'Transaction' AND item.parentfield = 'items'
           WHERE txn.docstatus = 51 AND item.party_type = 'Buyer' AND item.party = $1
             AND txn.transaction_date >= $2 AND txn.transaction_date <= $3
           ORDER BY txn.transaction_date ASC, txn.creation ASC, item.idx ASC`,
          [buyer, fromDate, toDate]),
      ]);
      return {
        records: rows.map((row) => ({ ...row, debit: Number(row.debit ?? 0), credit: Number(row.credit ?? 0) })),
        buyers: buyerRows,
        openingBalance: Number(openingRows[0]?.balance ?? 0),
      };
    },
    { requireAuth: true },
  );

  registry.register(
    "accounting.get_buyer_open_invoices",
    async (ctx) => {
      const buyer = String(ctx.args.buyer ?? "").trim();
      const asOfDate = String(ctx.args.as_of_date ?? "").trim();
      if (!buyer) throw new Error("Buyer is required.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) throw new Error("A valid date is required.");
      const app = await getNodra();
      const invoices = await app.db.query<Record<string, unknown>>(
        `SELECT invoice.name AS invoice, invoice.invoice_date, invoice.due_date, invoice.grand_total,
                invoice.grand_total - COALESCE(SUM(CASE WHEN receipt.docstatus = 51
                  AND receipt.transaction_date <= $2
                  THEN allocation.allocated_amount ELSE 0 END), 0) AS outstanding
         FROM ${toTableName("SalesInvoice")} AS invoice
         LEFT JOIN ${toTableName("ReceiptAllocation")} AS allocation
           ON allocation.invoice = invoice.name
          AND allocation.parenttype = 'Transaction'
          AND allocation.parentfield = 'allocations'
         LEFT JOIN ${toTableName("Transaction")} AS receipt
           ON receipt.name = allocation.parent AND receipt.transaction_type = 'Receipt Entry'
         WHERE invoice.docstatus = 51 AND invoice.buyer = $1 AND invoice.invoice_date <= $2
         GROUP BY invoice.name, invoice.invoice_date, invoice.due_date, invoice.grand_total
         HAVING invoice.grand_total - COALESCE(SUM(CASE WHEN receipt.docstatus = 51
           AND receipt.transaction_date <= $2
           THEN allocation.allocated_amount ELSE 0 END), 0) > 0
         ORDER BY invoice.invoice_date ASC, invoice.name ASC`,
        [buyer, asOfDate],
      );
      return { invoices: invoices.map((row) => ({ ...row, outstanding: Number(row.outstanding ?? 0), grand_total: Number(row.grand_total ?? 0) })) };
    },
    { requireAuth: true },
  );

  registry.register(
    "accounting.get_buyer_outstanding_report",
    async (ctx) => {
      const asOfDate = String(ctx.args.as_of_date ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) {
        throw new Error("A valid date is required.");
      }

      const app = await getNodra();
      const invoiceTable = toTableName("SalesInvoice");
      const transactionTable = toTableName("Transaction");
      const itemTable = toTableName("TransactionItem");
      const partyTable = toTableName("Party");
      const brokerTable = toTableName("Broker");
      const invoiceItemTable = toTableName("SalesInvoiceItem");
      const lotTable = toTableName("Lots");
      const allocationTable = toTableName("ReceiptAllocation");
      const params: unknown[] = [asOfDate];
      const [rows, buyers, brokers, partyBalances, buyerAdvances] = await Promise.all([
        app.db.query<Record<string, unknown>>(
          `SELECT invoice.name AS invoice_no, invoice.invoice_date AS bill_date, invoice.due_date,
                  invoice.buyer AS party, party.title AS party_title,
                  invoice.broker, broker.title AS broker_title,
                  (SELECT MIN(lot.factory)
                   FROM ${invoiceItemTable} AS invoice_item
                   INNER JOIN ${lotTable} AS lot ON lot.name = invoice_item.lot
                   WHERE invoice_item.parent = invoice.name
                     AND invoice_item.parenttype = 'SalesInvoice'
                     AND invoice_item.parentfield = 'items') AS factory,
                  invoice.grand_total AS invoice_amount,
                  COALESCE((SELECT SUM(allocation.allocated_amount)
                    FROM ${allocationTable} AS allocation
                    INNER JOIN ${transactionTable} AS receipt
                      ON receipt.name = allocation.parent
                     AND allocation.parenttype = 'Transaction'
                     AND allocation.parentfield = 'allocations'
                    WHERE receipt.docstatus = 51
                      AND receipt.transaction_type = 'Receipt Entry'
                      AND receipt.transaction_date <= $1
                      AND allocation.invoice = invoice.name), 0) AS allocated_amount,
                  (SELECT COALESCE(SUM(COALESCE(balance_item.debit, 0) - COALESCE(balance_item.credit, 0)), 0)
                   FROM ${transactionTable} AS balance_txn
                   INNER JOIN ${itemTable} AS balance_item
                     ON balance_item.parent = balance_txn.name
                    AND balance_item.parenttype = 'Transaction'
                    AND balance_item.parentfield = 'items'
                   WHERE balance_txn.docstatus = 51
                     AND balance_txn.transaction_date <= $1
                     AND balance_item.party_type = 'Buyer'
                     AND balance_item.party = invoice.buyer) AS buyer_balance
           FROM ${invoiceTable} AS invoice
           LEFT JOIN ${partyTable} AS party ON party.name = invoice.buyer
           LEFT JOIN ${brokerTable} AS broker ON broker.name = invoice.broker
           WHERE invoice.docstatus = 51 AND invoice.invoice_date <= $1
           ORDER BY invoice.invoice_date ASC, invoice.name ASC`, params),
        app.db.query<{ value: string; label: string }>(
          `SELECT DISTINCT party.name AS value, party.title AS label FROM ${invoiceTable} AS invoice
           LEFT JOIN ${partyTable} AS party ON party.name = invoice.buyer
           WHERE invoice.docstatus = 51 ORDER BY party.title ASC`),
        app.db.query<{ value: string; label: string }>(
          `SELECT DISTINCT broker.name AS value, broker.title AS label FROM ${invoiceTable} AS invoice
           LEFT JOIN ${brokerTable} AS broker ON broker.name = invoice.broker
           WHERE invoice.docstatus = 51 ORDER BY broker.title ASC`),
        app.db.query<{ party: string; party_title: string; balance: number | string }>(
          `SELECT item.party, party.title AS party_title,
                  SUM(COALESCE(item.debit, 0) - COALESCE(item.credit, 0)) AS balance
           FROM ${transactionTable} AS txn
           INNER JOIN ${itemTable} AS item
             ON item.parent = txn.name AND item.parenttype = 'Transaction' AND item.parentfield = 'items'
           LEFT JOIN ${partyTable} AS party ON party.name = item.party
           WHERE txn.docstatus = 51 AND txn.transaction_date <= $1
             AND item.party_type = 'Buyer' AND item.party IS NOT NULL AND item.party <> ''
           GROUP BY item.party, party.title
           HAVING SUM(COALESCE(item.debit, 0) - COALESCE(item.credit, 0)) > 0
           ORDER BY party.title ASC`, [asOfDate]),
        app.db.query<{ buyer: string; advance_balance: number | string }>(
          `SELECT receipt_item.party AS buyer,
                  GREATEST(0, COALESCE(SUM(receipt_item.credit), 0) - COALESCE((
                    SELECT SUM(allocation.allocated_amount)
                    FROM ${allocationTable} AS allocation
                    INNER JOIN ${transactionTable} AS receipt ON receipt.name = allocation.parent
                    INNER JOIN ${invoiceTable} AS allocated_invoice
                      ON allocated_invoice.name = allocation.invoice AND allocated_invoice.docstatus = 51
                    WHERE receipt.docstatus = 51
                      AND receipt.transaction_type = 'Receipt Entry'
                      AND receipt.transaction_date <= $1
                      AND allocation.parenttype = 'Transaction'
                      AND allocation.parentfield = 'allocations'
                      AND EXISTS (
                        SELECT 1 FROM ${itemTable} AS receipt_buyer
                        WHERE receipt_buyer.parent = receipt.name
                          AND receipt_buyer.parenttype = 'Transaction'
                          AND receipt_buyer.parentfield = 'items'
                          AND receipt_buyer.party_type = 'Buyer'
                          AND receipt_buyer.party = receipt_item.party
                      )
                  ), 0)) AS advance_balance
           FROM ${transactionTable} AS receipt_txn
           INNER JOIN ${itemTable} AS receipt_item
             ON receipt_item.parent = receipt_txn.name
            AND receipt_item.parenttype = 'Transaction'
            AND receipt_item.parentfield = 'items'
           WHERE receipt_txn.docstatus = 51
             AND receipt_txn.transaction_type = 'Receipt Entry'
             AND receipt_txn.transaction_date <= $1
             AND receipt_item.party_type = 'Buyer'
             AND receipt_item.credit > 0
           GROUP BY receipt_item.party
           HAVING GREATEST(0, COALESCE(SUM(receipt_item.credit), 0) - COALESCE((
             SELECT SUM(allocation.allocated_amount)
             FROM ${allocationTable} AS allocation
             INNER JOIN ${transactionTable} AS receipt ON receipt.name = allocation.parent
                    INNER JOIN ${invoiceTable} AS allocated_invoice
                      ON allocated_invoice.name = allocation.invoice AND allocated_invoice.docstatus = 51
             WHERE receipt.docstatus = 51
               AND receipt.transaction_type = 'Receipt Entry'
               AND receipt.transaction_date <= $1
               AND allocation.parenttype = 'Transaction'
               AND allocation.parentfield = 'allocations'
               AND EXISTS (
                 SELECT 1 FROM ${itemTable} AS receipt_buyer
                 WHERE receipt_buyer.parent = receipt.name
                   AND receipt_buyer.parenttype = 'Transaction'
                   AND receipt_buyer.parentfield = 'items'
                   AND receipt_buyer.party_type = 'Buyer'
                   AND receipt_buyer.party = receipt_item.party
               )
           ), 0)) > 0
           ORDER BY receipt_item.party ASC`, [asOfDate]),
      ]);

      return {
        records: rows.map((row) => ({
          ...row,
          invoice_amount: Number(row.invoice_amount ?? 0),
          allocated_amount: Number(row.allocated_amount ?? 0),
          buyer_balance: Number(row.buyer_balance ?? 0),
        })),
        buyers,
        brokers,
        partyBalances: partyBalances.map((row) => ({ ...row, balance: Number(row.balance ?? 0) })),
        buyerAdvances: buyerAdvances.map((row) => ({ ...row, advance_balance: Number(row.advance_balance ?? 0) })),
      };
    },
    { requireAuth: true },
  );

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
      const userTable = toTableName("User");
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
                  txn.reference_name, txn.description, txn.owner AS received_by,
                  received_by_user.full_name AS received_by_name,
                  item.party AS buyer, party.title AS buyer_title, item.debit, item.credit
           FROM ${transactionTable} AS txn
           INNER JOIN ${itemTable} AS item
             ON item.parent = txn.name
            AND item.parenttype = 'Transaction'
            AND item.parentfield = 'items'
           LEFT JOIN ${partyTable} AS party ON party.name = item.party
           LEFT JOIN ${userTable} AS received_by_user ON received_by_user.name = txn.owner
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
      const allocations = Array.isArray(ctx.args.allocations)
        ? ctx.args.allocations.map((value) => {
            const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
            return { invoice: String(row.invoice ?? "").trim(), allocated_amount: Number(row.allocated_amount) };
          }).filter((row) => row.invoice || row.allocated_amount)
        : [];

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
      const allocationTotal = allocations.reduce((sum, row) => sum + row.allocated_amount, 0);
      if (allocations.some((row) => !row.invoice || !Number.isFinite(row.allocated_amount) || row.allocated_amount <= 0)) {
        throw new Error("Each invoice allocation must have an invoice and a positive amount.");
      }
      if (new Set(allocations.map((row) => row.invoice)).size !== allocations.length) {
        throw new Error("Allocate each invoice only once per receipt.");
      }
      if (allocationTotal - amount > 0.01) {
        throw new Error("Total invoice allocation cannot exceed the amount received.");
      }

      const app = await getNodra();
      if (allocations.length) {
        const invoiceRows = await app.db.query<{ invoice: string; buyer: string; invoice_date: string; outstanding: number | string }>(
          `SELECT invoice.name AS invoice, invoice.buyer, invoice.invoice_date,
                  invoice.grand_total - COALESCE(SUM(CASE WHEN receipt.docstatus = 51
                    AND receipt.transaction_date <= $${allocations.length + 1}
                    THEN allocation.allocated_amount ELSE 0 END), 0) AS outstanding
           FROM ${toTableName("SalesInvoice")} AS invoice
           LEFT JOIN ${toTableName("ReceiptAllocation")} AS allocation
             ON allocation.invoice = invoice.name AND allocation.parenttype = 'Transaction'
            AND allocation.parentfield = 'allocations'
           LEFT JOIN ${toTableName("Transaction")} AS receipt
             ON receipt.name = allocation.parent AND receipt.transaction_type = 'Receipt Entry'
           WHERE invoice.docstatus = 51
             AND invoice.name IN (${allocations.map((_, index) => `$${index + 1}`).join(", ")})
           GROUP BY invoice.name, invoice.buyer, invoice.invoice_date, invoice.grand_total`,
          [...allocations.map((row) => row.invoice), transactionDate],
        );
        const byInvoice = new Map(invoiceRows.map((row) => [row.invoice, row]));
        for (const allocation of allocations) {
          const invoice = byInvoice.get(allocation.invoice);
          if (!invoice || invoice.buyer !== buyer || invoice.invoice_date > transactionDate) {
            throw new Error(`Invoice ${allocation.invoice} is not eligible for this buyer and receipt date.`);
          }
          if (allocation.allocated_amount - Number(invoice.outstanding ?? 0) > 0.01) {
            throw new Error(`Allocation exceeds the outstanding balance for invoice ${allocation.invoice}.`);
          }
        }
      }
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
        allocations,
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
