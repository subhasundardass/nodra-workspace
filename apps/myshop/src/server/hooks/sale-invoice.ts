import type { WorkflowActionHooks } from "nodra/orm/workflow-hooks.js";
import { Transaction } from "../../../doctypes/transaction/transaction";
import { getNodra } from "../nodra-app";
import { StockService, type StockLocation } from "../services/stock.service";

const EPSILON = 0.000001;

type InvoiceItem = {
  dispatch?: unknown;
  sale_book?: unknown;
  lot?: unknown;
  bags?: unknown;
  kgs?: unknown;
};

type StockMovement = {
  dispatch: string;
  lot: string;
  bags: number;
  quantity: number;
  source: StockLocation;
};

function getText(value: unknown): string {
  return String(value ?? "").trim();
}

function getNumber(value: unknown, field: string): number {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    throw new Error(`Invalid ${field} in Sales Invoice.`);
  }

  return number;
}

async function getStockSource(
  stockService: StockService,
  lot: string,
  bags: number,
  quantity: number,
): Promise<StockLocation> {
  const balance = await stockService.getLotStockBalance(lot);

  const eligibleSources = balance.locations.filter(
    (item) => item.bags >= bags && item.quantity + EPSILON >= quantity,
  );

  if (eligibleSources.length === 0) {
    throw new Error(
      `Insufficient stock for Lot ${lot}. ` +
        `Required: ${bags} bags / ${quantity} KG. ` +
        `Factory: ${balance.factory_bags} bags / ${balance.factory_quantity} KG. ` +
        `Warehouse: ${balance.warehouse_bags} bags / ${balance.warehouse_quantity} KG.`,
    );
  }

  if (eligibleSources.length > 1) {
    throw new Error(
      `Lot ${lot} has sufficient stock in multiple locations. ` +
        `An explicit stock source is required.`,
    );
  }

  return eligibleSources[0]!.location;
}

function getReturnDestination(movement: any): StockLocation {
  const locationType = getText(movement.get("location_type"));
  const factory = getText(movement.get("factory"));
  const warehouse = getText(movement.get("warehouse"));

  if (locationType === "Factory" && factory && !warehouse) {
    return {
      location_type: "Factory",
      factory,
    };
  }

  if (locationType === "Warehouse" && warehouse && !factory) {
    return {
      location_type: "Warehouse",
      warehouse,
    };
  }

  throw new Error(
    `Invalid stock location in original SalesInvoice movement. ` +
      `Type: ${locationType || "Empty"}, ` +
      `Factory: ${factory || "Empty"}, ` +
      `Warehouse: ${warehouse || "Empty"}.`,
  );
}

function getInvoiceItems(value: unknown): InvoiceItem[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("Sales Invoice must contain at least one item.");
  }

  return value as InvoiceItem[];
}

async function createSalesInvoiceTransaction(
  orm: any,
  doc: any,
): Promise<void> {
  const invoice = getText(doc.name);
  const existing = await orm.getList("Transaction", {
    filters: { reference_doctype: "SalesInvoice", reference_name: invoice },
    limit: 1,
  });

  // Workflow hooks may be retried; keep invoice posting idempotent.
  if (existing.length > 0) return;

  const app = await getNodra();
  const meta = app.registry.get("Transaction");
  if (!meta) throw new Error("Transaction DocType is not registered.");

  const buyer = getText(doc.get("buyer"));
  const invoiceDate = getText(doc.get("invoice_date"));
  const subtotal = Number(doc.get("subtotal"));
  const cgst = Number(doc.get("cgst_amount") ?? 0);
  const sgst = Number(doc.get("sgst_amount") ?? 0);
  const igst = Number(doc.get("igst_amount") ?? 0);
  const grandTotal = Number(doc.get("grand_total"));

  if (
    !buyer ||
    !invoiceDate ||
    !Number.isFinite(grandTotal) ||
    grandTotal <= 0
  ) {
    throw new Error("Sales Invoice accounting details are incomplete.");
  }

  const items = [
    {
      account: "Buyer Receivable",
      party_type: "Buyer",
      party: buyer,
      debit: grandTotal,
      credit: 0,
      description: `Receivable for Sales Invoice ${invoice}`,
    },
    {
      account: "Sales Income",
      debit: 0,
      credit: subtotal,
      description: `Sales income for Sales Invoice ${invoice}`,
    },
    ...[
      { label: "CGST", amount: cgst },
      { label: "SGST", amount: sgst },
      { label: "IGST", amount: igst },
    ]
      .filter((tax) => tax.amount > 0)
      .map(({ label, amount }) => ({
        account: "Duties and Taxes",
        debit: 0,
        credit: amount,
        description: `${label} on Sales Invoice ${invoice}`,
      })),
  ];

  const debit = items.reduce((sum, item) => sum + item.debit, 0);
  const credit = items.reduce((sum, item) => sum + item.credit, 0);
  if (Math.abs(debit - credit) > 0.01) {
    throw new Error(
      `Sales Invoice ${invoice} accounting entries do not balance. Debit ${debit}; credit ${credit}.`,
    );
  }

  const transaction = new Transaction(meta, {
    transaction_date: invoiceDate,
    transaction_type: "Sales Invoice",
    reference_doctype: "SalesInvoice",
    reference_name: invoice,
    description: `Sales Invoice ${invoice}`,
    remarks: getText(doc.get("remarks")),
    items,
    total_debit: debit,
    total_credit: credit,
    difference: 0,
    workflow_state: "Confirmed",
    docstatus: 51,
  });

  await orm.insert(transaction);
}

export const salesInvoiceHooks: WorkflowActionHooks = {
  "SalesInvoice.Confirm": async ({ orm, doc }) => {
    const invoice = getText(doc.name);

    if (!invoice) {
      throw new Error("Sales Invoice ID is required.");
    }

    const invoiceDate = getText(doc.get("invoice_date"));

    if (!invoiceDate) {
      throw new Error("Invoice Date is required.");
    }

    const items = getInvoiceItems(doc.get("items"));
    const stockService = new StockService(orm);

    // Validate all invoice items before posting stock movements.
    const movements: StockMovement[] = [];
    const seenDispatches = new Set<string>();

    for (const item of items) {
      const dispatchName = getText(item.dispatch);
      const lot = getText(item.lot);

      if (!dispatchName || !lot) {
        throw new Error(
          "Every Sales Invoice item must have a Dispatch and Lot.",
        );
      }

      if (seenDispatches.has(dispatchName)) {
        throw new Error(`Duplicate Dispatch ${dispatchName} in Sales Invoice.`);
      }

      seenDispatches.add(dispatchName);

      const dispatch = await orm.getDoc("Dispatch", dispatchName);

      if (!dispatch) {
        throw new Error(`Dispatch ${dispatchName} not found.`);
      }

      if (Number(dispatch.get("docstatus")) !== 51) {
        throw new Error(`Dispatch ${dispatchName} must be confirmed.`);
      }

      const saleBookName = getText(dispatch.get("sale_book"));

      if (!saleBookName) {
        throw new Error(`Sale Book is missing on Dispatch ${dispatchName}.`);
      }

      const saleBook = await orm.getDoc("SaleBook", saleBookName);

      if (!saleBook || Number(saleBook.get("docstatus")) !== 51) {
        throw new Error(
          `Confirmed SaleBook not found for Dispatch ${dispatchName}.`,
        );
      }

      const actualLot = getText(saleBook.get("lot"));

      if (actualLot !== lot) {
        throw new Error(
          `Lot mismatch in Sales Invoice item for Dispatch ${dispatchName}.`,
        );
      }

      const bags = getNumber(item.bags, "bags");
      const quantity = getNumber(item.kgs, "quantity");

      if (
        bags !== Number(dispatch.get("total_bags")) ||
        Math.abs(quantity - Number(dispatch.get("total_kgs"))) > EPSILON
      ) {
        throw new Error(
          `Invoice quantities do not match Dispatch ${dispatchName}.`,
        );
      }

      movements.push({
        dispatch: dispatchName,
        lot,
        bags,
        quantity,
        source: await getStockSource(stockService, lot, bags, quantity),
      });
    }

    // Deduct stock against each Dispatch.
    for (const movement of movements) {
      const existing = await orm.getList("StockLedger", {
        filters: {
          voucher_type: "SalesInvoice",
          voucher_no: invoice,
          voucher_detail_no: movement.dispatch,
          movement_type: "Dispatch",
        },
        limit: 1,
      });

      // Prevent duplicate deduction on retry.
      if (existing.length > 0) {
        continue;
      }

      await stockService.moveStock({
        lot: movement.lot,
        movement_type: "Dispatch",
        bags: movement.bags,
        quantity: movement.quantity,
        source: movement.source,
        voucher_type: "SalesInvoice",
        voucher_no: invoice,
        voucher_detail_no: movement.dispatch,
        posting_date: invoiceDate,
        remarks: `Stock deducted against Sales Invoice ${invoice}.`,
      });
    }

    await createSalesInvoiceTransaction(orm, doc);
  },

  "SalesInvoice.Cancel": async ({ orm, doc }) => {
    const invoice = getText(doc.name);

    if (!invoice) {
      throw new Error("Sales Invoice ID is required.");
    }

    const invoiceDate = getText(doc.get("invoice_date"));
    const items = getInvoiceItems(doc.get("items"));
    const stockService = new StockService(orm);

    for (const item of items) {
      const dispatchName = getText(item.dispatch);
      const lot = getText(item.lot);

      if (!dispatchName || !lot) {
        throw new Error("Invalid Sales Invoice item.");
      }

      const dispatch = await orm.getDoc("Dispatch", dispatchName);

      if (!dispatch) {
        throw new Error(`Dispatch ${dispatchName} not found.`);
      }

      const existingMovement = await orm.getList("StockLedger", {
        filters: {
          voucher_type: "SalesInvoice",
          voucher_no: invoice,
          voucher_detail_no: dispatchName,
          movement_type: "Dispatch",
        },
        limit: 1,
      });

      // No stock was deducted for this invoice item.
      if (existingMovement.length === 0) {
        continue;
      }

      const existingReturn = await orm.getList("StockLedger", {
        filters: {
          voucher_type: "SalesInvoice",
          voucher_no: invoice,
          voucher_detail_no: dispatchName,
          movement_type: "Return In",
        },
        limit: 1,
      });

      // Prevent duplicate stock restoration.
      if (existingReturn.length > 0) {
        continue;
      }

      const bags = getNumber(item.bags, "bags");
      const quantity = getNumber(item.kgs, "quantity");
      const destination = getReturnDestination(existingMovement[0]);

      await stockService.moveStock({
        lot,
        movement_type: "Return In",
        bags,
        quantity,
        destination,
        voucher_type: "SalesInvoice",
        voucher_no: invoice,
        voucher_detail_no: dispatchName,
        posting_date: invoiceDate,
        remarks: `Stock restored after cancellation of Sales Invoice ${invoice}.`,
      });
    }
  },
};
