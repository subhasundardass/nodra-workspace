import type { MethodRegistry } from "nodra";
import { getNodra } from "../nodra-app";
import { serialise } from "../http";
import { getAssignedFactory, isFactoryUser } from "../factory-access";

type Row = Record<string, unknown>;
const text = (value: unknown) => String(value ?? "").trim();
const number = (value: unknown) => {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
};
const statusOf = (row: Row) =>
  Number(row.docstatus) === 51 ? "Confirmed" :
  Number(row.docstatus) === 98 ? "Cancelled" : "Draft";

async function all(app: Awaited<ReturnType<typeof getNodra>>, doctype: string): Promise<Row[]> {
  const result: Row[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await app.orm.getList(doctype, { limit: 500, offset });
    result.push(...page.map((item) => serialise(item) as Row));
    if (page.length < 500) break;
  }
  return result;
}

export function registerSalesInvoiceReportMethods(registry: MethodRegistry): void {
  registry.register("salesinvoice.register_report", async (ctx) => {
    const app = await getNodra();
    const args = ctx.args ?? {};
    const fromDate = text(args.from_date);
    const toDate = text(args.to_date);
    const selectedFactory = text(args.factory);
    const requestedStatus = text(args.status) || "All";

    const methodUser = ctx.user as { roles?: string[]; defaultFactory?: string | null } | undefined;
    const factoryUser = isFactoryUser(methodUser);
    const assignedFactory = getAssignedFactory(methodUser);
    if (factoryUser && !assignedFactory) {
      throw new Error("Your user account is not assigned to a Factory. Contact your administrator.");
    }
    const factoryFilter = factoryUser ? assignedFactory! : selectedFactory;

    const [invoices, dispatches, sales, lots, parties, brokers] = await Promise.all([
      all(app, "SalesInvoice"), all(app, "Dispatch"), all(app, "SaleBook"),
      all(app, "Lots"), all(app, "Party"), all(app, "Broker"),
    ]);
    const saleMap = new Map(sales.map((row) => [text(row.name), row]));
    const lotMap = new Map(lots.map((row) => [text(row.name), row]));
    const dispatchMap = new Map(dispatches.map((row) => [text(row.name), row]));
    const title = (rows: Row[], name: unknown) => {
      const row = rows.find((item) => text(item.name) === text(name));
      return text(row?.title || row?.party_name || row?.broker_name || row?.name);
    };
    const inRange = (date: unknown) => {
      const value = text(date).slice(0, 10);
      return (!fromDate || value >= fromDate) && (!toDate || value <= toDate);
    };
    const factoryOfSale = (saleName: unknown) => text(lotMap.get(text(saleMap.get(text(saleName))?.lot))?.factory);
    const childFor = (item: Row) => {
      const sale = saleMap.get(text(item.sale_book)) ?? {};
      const lot = lotMap.get(text(item.lot || sale.lot)) ?? {};
      const dispatch = dispatchMap.get(text(item.dispatch)) ?? {};
      return {
        dispatch: text(item.dispatch), sale_book: text(item.sale_book),
        lot: text(item.lot || sale.lot), lot_no: text(lot.lot_no),
        factory: text(lot.factory), brand: text(item.mark_brand || sale.sale_brand || lot.original_brand),
        grade: text(item.grade || sale.grade || lot.grade),
        bags: number(item.bags ?? dispatch.total_bags),
        kgs: number(item.kgs ?? dispatch.total_kgs),
        rate: number(item.rate ?? sale.rate), amount: number(item.amount),
      };
    };

    let documents: Row[];
    if (requestedStatus === "Pending") {
      const reserved = new Set<string>();
      for (const invoice of invoices) {
        if (Number(invoice.docstatus) === 98) continue;
        const doc = await app.orm.getDoc("SalesInvoice", text(invoice.name));
        const items = doc?.get("items");
        if (Array.isArray(items)) for (const item of items) {
          const row = item as Row;
          if (text(row.dispatch)) reserved.add(text(row.dispatch));
        }
      }
      documents = dispatches.filter((dispatch) => {
        const sale = saleMap.get(text(dispatch.sale_book));
        return Number(dispatch.docstatus) === 51 &&
          !reserved.has(text(dispatch.name)) &&
          Boolean(sale) &&
          (!factoryFilter || factoryOfSale(sale!.name) === factoryFilter) &&
          inRange(dispatch.dispatch_date);
      }).map((dispatch) => {
        const sale = saleMap.get(text(dispatch.sale_book))!;
        const item = childFor({
          dispatch: dispatch.name, sale_book: sale.name, lot: sale.lot,
          bags: dispatch.total_bags, kgs: dispatch.total_kgs,
          rate: sale.rate, amount: number(dispatch.total_kgs) * number(sale.rate),
        });
        return {
          name: text(dispatch.name), report_date: text(dispatch.dispatch_date),
          status: "Pending", buyer: text(dispatch.party),
          buyer_name: title(parties, dispatch.party), broker: text(sale.broker),
          broker_name: title(brokers, sale.broker), total_bags: item.bags,
          total_kgs: item.kgs, taxable_amount: item.amount, grand_total: item.amount,
          children: [item],
        };
      });
    } else {
      documents = [];
      for (const invoice of invoices) {
        const date = invoice.invoice_date;
        if (!inRange(date)) continue;
        const doc = await app.orm.getDoc("SalesInvoice", text(invoice.name));
        const rawItems = doc?.get("items");
        const items = Array.isArray(rawItems) ? rawItems as Row[] : [];
        const allChildren = items.map(childFor);
        const children = factoryFilter
          ? allChildren.filter((item) => item.factory === factoryFilter)
          : allChildren;
        if (children.length === 0) continue;
        const buyer = text(invoice.buyer);
        const broker = text(invoice.broker);
        documents.push({
          ...invoice, name: text(invoice.name), report_date: text(date),
          status: statusOf(invoice), buyer, buyer_name: title(parties, buyer),
          broker, broker_name: title(brokers, broker),
          total_bags: factoryFilter ? children.reduce((sum, item) => sum + number(item.bags), 0) : number(invoice.total_bags),
          total_kgs: factoryFilter ? children.reduce((sum, item) => sum + number(item.kgs), 0) : number(invoice.total_kgs),
          taxable_amount: factoryFilter ? children.reduce((sum, item) => sum + number(item.amount), 0) : number(invoice.subtotal),
          grand_total: factoryFilter ? children.reduce((sum, item) => sum + number(item.amount), 0) : number(invoice.grand_total),
          children,
        });
      }
    }
    documents.sort((a, b) => text(b.report_date).localeCompare(text(a.report_date)) || text(b.name).localeCompare(text(a.name)));
    const factories = [...new Set(lots.map((lot) => text(lot.factory)).filter(Boolean))].sort();
    return { documents, factories: factoryUser ? [assignedFactory] : factories, is_factory_user: factoryUser, assigned_factory: assignedFactory, total_count: documents.length };
  }, { requireAuth: true });
}
