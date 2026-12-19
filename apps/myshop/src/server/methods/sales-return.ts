import { Document, type MethodRegistry } from "nodra";
import type { ORM } from "nodra/orm/crud";
import { getNodra } from "../nodra-app";
import { serialise } from "../http";
import { StockService } from "../services/stock.service";

type Data = Record<string, unknown>;
const text = (value: unknown) => String(value ?? "").trim();
const num = (value: unknown) => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const confirmed = (doc: Data) => Number(doc.docstatus) === 51 || doc.workflow_state === "Confirmed";
const childValue = (row: unknown, field: string): unknown => {
  if (!row || typeof row !== "object") return undefined;
  const value = row as { get?: (name: string) => unknown; [key: string]: unknown };
  const result = typeof value.get === "function" ? value.get(field) : undefined;
  return result ?? value[field];
};
const asData = (value: unknown): Data => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return serialise(value) as Data;
};

async function getReturnableItems(orm: ORM, invoiceName: string) {
  const invoice = await orm.getDoc("SalesInvoice", invoiceName);
  if (!invoice) throw new Error(`Sales Invoice ${invoiceName} not found.`);
  const invoiceData = asData(invoice);
  if (!confirmed(invoiceData)) throw new Error("Only confirmed Sales Invoices can be returned.");
  const invoiceItems = invoice.get("items");
  if (!Array.isArray(invoiceItems) || invoiceItems.length === 0) throw new Error("The Sales Invoice has no items.");

  const returns = await orm.getList("SalesReturn", { filters: { docstatus: 51 }, limit: 10000 });
  const returned = new Map<string, { bags: number; kgs: number }>();
  for (const record of returns) {
    const rows = record.get("items");
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const key = text(childValue(row, "sales_invoice_item"));
      if (!key) continue;
      const current = returned.get(key) ?? { bags: 0, kgs: 0 };
      current.bags += num(childValue(row, "return_bags"));
      current.kgs += num(childValue(row, "return_kgs"));
      returned.set(key, current);
    }
  }

  return {
    invoice: invoiceData,
    items: invoiceItems.map((row) => {
      const id = text(childValue(row, "name"));
      const previous = returned.get(id) ?? { bags: 0, kgs: 0 };
      const invoicedBags = num(childValue(row, "bags"));
      const invoicedKgs = num(childValue(row, "kgs"));
      return {
        sales_invoice_item: id,
        dispatch: text(childValue(row, "dispatch")),
        lot: text(childValue(row, "lot")),
        mark_brand: text(childValue(row, "mark_brand")),
        grade: text(childValue(row, "grade")),
        invoiced_bags: invoicedBags,
        invoiced_kgs: invoicedKgs,
        previously_returned_bags: previous.bags,
        previously_returned_kgs: Number(previous.kgs.toFixed(3)),
        available_bags: Math.max(0, invoicedBags - previous.bags),
        available_kgs: Number(Math.max(0, invoicedKgs - previous.kgs).toFixed(3)),
        rate: num(childValue(row, "rate")),
      };
    }),
  };
}

export function registerSalesReturnMethods(registry: MethodRegistry): void {
  registry.register("salesreturn.get_invoice_items", async (ctx) => {
    const app = await getNodra();
    const invoiceName = text(ctx.args.sales_invoice);
    if (!invoiceName) throw new Error("Sales Invoice is required.");
    const result = await getReturnableItems(app.orm, invoiceName);
    const lots = await app.orm.getList("Lots", { limit: 10000 });
    const lotMap = new Map(lots.map((lot) => [text(lot.get("name")), lot]));
    const rows = result.items.map((item) => {
      const lot = lotMap.get(item.lot);
      return {
        ...item,
        default_location_type: "Factory",
        default_factory: text(lot?.get("factory")),
      };
    });
    return {
      sales_invoice: invoiceName,
      buyer: text(result.invoice.buyer),
      broker: text(result.invoice.broker),
      items: rows,
    };
  }, { requireAuth: true });

  registry.register("salesreturn.create", async (ctx) => {
    const app = await getNodra();
    const raw = ctx.args.data;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid Sales Return data.");
    const data = raw as Data;
    const invoiceName = text(data.sales_invoice);
    const returnDate = text(data.return_date);
    const locationType = text(data.receiving_location_type);
    const factory = text(data.receiving_factory);
    const warehouse = text(data.receiving_warehouse);
    if (!invoiceName || !returnDate) throw new Error("Sales Invoice and Return Date are required.");
    if (locationType === "Factory" ? (!factory || warehouse) : locationType === "Warehouse" ? (!warehouse || factory) : true) {
      throw new Error("Select one valid receiving Factory or Warehouse.");
    }
    const locationDoc = await app.orm.getDoc(locationType, locationType === "Factory" ? factory : warehouse);
    if (!locationDoc) throw new Error("The selected receiving location does not exist.");

    const source = await getReturnableItems(app.orm, invoiceName);
    const selected = Array.isArray(data.items) ? data.items as Data[] : [];
    if (!selected.length) throw new Error("Enter at least one returned item.");
    const byId = new Map(source.items.map((item) => [item.sales_invoice_item, item]));
    const rows: Data[] = [];
    let bags = 0, kgs = 0, amount = 0;
    for (const entry of selected) {
      const id = text(entry.sales_invoice_item);
      const original = byId.get(id);
      if (!original) throw new Error("A selected item does not belong to the Sales Invoice.");
      const returnBags = num(entry.return_bags);
      const returnKgs = num(entry.return_kgs);
      if (!Number.isSafeInteger(returnBags) || returnBags <= 0 || !Number.isFinite(returnKgs) || returnKgs <= 0) {
        throw new Error(`Enter a positive return quantity for Lot ${original.lot}.`);
      }
      if (returnBags > original.available_bags || returnKgs - original.available_kgs > 0.000001) {
        throw new Error(`Return quantity exceeds the remaining invoiced quantity for Lot ${original.lot}. Available: ${original.available_bags} bags / ${original.available_kgs} KG.`);
      }
      const lineAmount = Number((returnKgs * original.rate).toFixed(2));
      rows.push({
        sales_invoice_item: id, dispatch: original.dispatch, lot: original.lot,
        mark_brand: original.mark_brand, grade: original.grade,
        invoiced_bags: original.invoiced_bags, invoiced_kgs: original.invoiced_kgs,
        previously_returned_bags: original.previously_returned_bags,
        previously_returned_kgs: original.previously_returned_kgs,
        return_bags: returnBags, return_kgs: Number(returnKgs.toFixed(3)),
        rate: original.rate, amount: lineAmount,
      });
      bags += returnBags; kgs += returnKgs; amount += lineAmount;
    }
    if (new Set(rows.map((row) => row.sales_invoice_item)).size !== rows.length) throw new Error("Duplicate invoice items are not allowed.");

    const meta = app.registry.get("SalesReturn");
    if (!meta) throw new Error("SalesReturn DocType is not registered.");
    const doc = new Document(meta, {
      sales_invoice: invoiceName, buyer: text(source.invoice.buyer), broker: text(source.invoice.broker),
      return_date: returnDate, receiving_location_type: locationType,
      receiving_factory: locationType === "Factory" ? factory : "",
      receiving_warehouse: locationType === "Warehouse" ? warehouse : "",
      reason: text(data.reason), remarks: text(data.remarks), items: rows,
      total_bags: bags, total_kgs: Number(kgs.toFixed(3)),
      return_amount: Number(amount.toFixed(2)), workflow_state: "Draft", docstatus: 0,
    });
    const inserted = await app.orm.insert(doc);
    return serialise(inserted);
  }, { requireAuth: true });

  registry.register("salesreturn.get_list", async (ctx) => {
    const app = await getNodra();
    const limit = Math.min(Math.max(Math.trunc(num(ctx.args.limit) || 100), 1), 1000);
    const offset = Math.max(0, Math.trunc(num(ctx.args.offset)));
    const records = await app.orm.getList("SalesReturn", { limit, offset, orderBy: "return_date desc" });
    const [parties, brokers] = await Promise.all([
      app.orm.getList("Party", { limit: 10000 }),
      app.orm.getList("Broker", { limit: 10000 }),
    ]);
    const partyMap = new Map(parties.map((p) => [text(p.get("name")), text(p.get("title") || p.get("party_name"))]));
    const brokerMap = new Map(brokers.map((p) => [text(p.get("name")), text(p.get("title") || p.get("broker_name"))]));
    return {
      documents: records.map((record) => {
        const data = asData(record);
        return { ...data, buyer_title: partyMap.get(text(data.buyer)) || text(data.buyer), broker_title: brokerMap.get(text(data.broker)) || text(data.broker) };
      }),
      total_count: await app.orm.getCount("SalesReturn"),
      limit, offset,
    };
  }, { requireAuth: true });

  registry.register("salesreturn.get", async (ctx) => {
    const app = await getNodra();
    const name = text(ctx.args.name);
    const doc = await app.orm.getDoc("SalesReturn", name);
    if (!doc) throw new Error(`Sales Return ${name} not found.`);
    return { document: asData(doc) };
  }, { requireAuth: true });

  registry.register("salesreturn.confirm", async (ctx) => {
    const app = await getNodra();
    const name = text(ctx.args.name);
    if (!name) throw new Error("Sales Return is required.");
    await app.orm.transaction(async (tx) => {
      const doc = await tx.getDoc("SalesReturn", name);
      if (!doc) throw new Error(`Sales Return ${name} not found.`);
      if (Number(doc.docstatus) !== 0) throw new Error("Only Draft Sales Returns can be confirmed.");
      const data = asData(doc);
      const invoiceName = text(data.sales_invoice);
      const buyer = text(data.buyer);
      const date = text(data.return_date);
      const current = await getReturnableItems(tx, invoiceName);
      const rows = Array.isArray(data.items) ? data.items as Data[] : [];
      if (!rows.length) throw new Error("Sales Return has no items.");
      const currentById = new Map(current.items.map((item) => [item.sales_invoice_item, item]));
      const locationType = text(data.receiving_location_type);
      if (locationType !== "Factory" && locationType !== "Warehouse") throw new Error("Invalid receiving location type.");
      const location = locationType === "Factory" ? text(data.receiving_factory) : text(data.receiving_warehouse);
      const locationDoc = await tx.getDoc(locationType, location);
      if (!locationDoc) throw new Error("The receiving location no longer exists.");
      const stockService = new StockService(tx);
      for (const row of rows) {
        const itemId = text(row.sales_invoice_item);
        const source = currentById.get(itemId);
        const bags = num(row.return_bags), quantity = num(row.return_kgs);
        if (!source || bags <= 0 || quantity <= 0 || bags > source.available_bags || quantity - source.available_kgs > 0.000001) {
          throw new Error(`Returnable quantity changed for Lot ${text(row.lot)}. Reopen the Sales Return and review quantities.`);
        }
        const description = `Sales Return ${name} received against Sales Invoice ${invoiceName}. Buyer: ${buyer}. Lot: ${source.lot}. Received at: ${location}.`;
        await stockService.moveStock({
          lot: source.lot, movement_type: "Return In", bags, quantity,
          destination: { location_type: locationType as "Factory" | "Warehouse", ...(locationType === "Factory" ? { factory: location } : { warehouse: location }) },
          voucher_type: "SalesReturn", voucher_no: name, voucher_detail_no: itemId,
          posting_date: date, sales_invoice: invoiceName, buyer, remarks: description,
        });
      }
      await tx.transition(doc, "Confirm");
    });
    return { success: true, name };
  }, { requireAuth: true });

  registry.register("salesreturn.cancel", async (ctx) => {
    const app = await getNodra();
    const name = text(ctx.args.name);
    if (!name) throw new Error("Sales Return is required.");
    await app.orm.transaction(async (tx) => {
      const doc = await tx.getDoc("SalesReturn", name);
      if (!doc) throw new Error(`Sales Return ${name} not found.`);
      if (Number(doc.docstatus) !== 51) throw new Error("Only Confirmed Sales Returns can be cancelled.");
      const data = asData(doc);
      const invoiceName = text(data.sales_invoice);
      const originals = await tx.getList("StockLedger", { filters: { voucher_type: "SalesReturn", voucher_no: name, movement_type: "Return In", is_reversal: false }, limit: 10000 });
      if (!originals.length) throw new Error("No original stock receipt entries were found; cancellation was stopped to protect stock history.");
      const stockService = new StockService(tx);
      for (const entry of originals) {
        const ledgerName = text(entry.get("name"));
        const alreadyReversed = await tx.getList("StockLedger", { filters: { against_ledger: ledgerName, is_reversal: true }, limit: 1 });
        if (alreadyReversed.length) throw new Error(`Stock receipt ${ledgerName} has already been reversed.`);
        const lot = text(entry.get("lot"));
        const locationType = text(entry.get("location_type")) as "Factory" | "Warehouse";
        const location = locationType === "Factory" ? text(entry.get("factory")) : text(entry.get("warehouse"));
        const bags = Math.abs(num(entry.get("bags")));
        const quantity = Math.abs(num(entry.get("quantity")));
        const description = `Stock reversal for cancelled Sales Return ${name}. Reverses the original receipt against Sales Invoice ${invoiceName}.`;
        await stockService.moveStock({
          lot, movement_type: "Return Out", bags, quantity,
          source: { location_type: locationType, ...(locationType === "Factory" ? { factory: location } : { warehouse: location }) },
          voucher_type: "SalesReturn", voucher_no: name,
          voucher_detail_no: text(entry.get("voucher_detail_no")),
          posting_date: new Date().toISOString().slice(0, 10),
          sales_invoice: invoiceName, buyer: text(data.buyer),
          is_reversal: true, against_ledger: ledgerName, remarks: description,
        });
      }
      await tx.transition(doc, "Cancel");
    });
    return { success: true, name };
  }, { requireAuth: true });
}
