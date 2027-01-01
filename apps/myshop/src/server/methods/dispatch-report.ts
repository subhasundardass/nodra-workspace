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

export function registerDispatchReportMethods(registry: MethodRegistry): void {
  registry.register("dispatch.report.index", async (ctx) => {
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

    const [sales, dispatches, lots, parties, brokers, transporters] = await Promise.all([
      all(app, "SaleBook"), all(app, "Dispatch"), all(app, "Lots"),
      all(app, "Party"), all(app, "Broker"), all(app, "Transporter"),
    ]);
    const lotMap = new Map(lots.map((row) => [text(row.name), row]));
    const saleMap = new Map(sales.map((row) => [text(row.name), row]));
    const title = (rows: Row[], name: unknown) => {
      const row = rows.find((item) => text(item.name) === text(name));
      return text(row?.title || row?.party_name || row?.broker_name || row?.name);
    };
    const dispatchBySale = new Map<string, Row[]>();
    for (const dispatch of dispatches) {
      const key = text(dispatch.sale_book);
      if (!key) continue;
      dispatchBySale.set(key, [...(dispatchBySale.get(key) ?? []), dispatch]);
    }

    const inRange = (date: unknown) => {
      const value = text(date).slice(0, 10);
      return (!fromDate || value >= fromDate) && (!toDate || value <= toDate);
    };
    const belongsToFactory = (sale: Row) => {
      const lot = lotMap.get(text(sale.lot));
      return Boolean(lot) && (!factoryFilter || text(lot?.factory) === factoryFilter);
    };
    const detail = (sale: Row, dispatch?: Row) => {
      const lot = lotMap.get(text(sale.lot)) ?? {};
      return {
        sale_book: text(sale.name),
        lot: text(sale.lot),
        lot_no: text(lot.lot_no),
        factory: text(lot.factory),
        brand: text(sale.sale_brand || lot.original_brand),
        grade: text(sale.grade || lot.grade),
        bags: number(dispatch?.total_bags ?? sale.sold_bags ?? sale.bags),
        kgs: number(dispatch?.total_kgs ?? sale.sold_quantity ?? sale.total_kgs),
        rate: number(sale.rate),
      };
    };

    let documents: Row[];
    if (requestedStatus === "Pending") {
      documents = sales.filter((sale) => {
        const related = dispatchBySale.get(text(sale.name)) ?? [];
        const hasActive = related.some((item) => Number(item.docstatus) !== 98);
        return !hasActive && belongsToFactory(sale) && inRange(sale.sale_date);
      }).map((sale) => {
        const child = detail(sale);
        return {
          name: text(sale.name), sale_book: text(sale.name),
          report_date: text(sale.sale_date), status: "Pending",
          buyer: text(sale.party), buyer_name: title(parties, sale.party),
          broker: text(sale.broker), broker_name: title(brokers, sale.broker),
          total_bags: child.bags, total_kgs: child.kgs, children: [child],
        };
      });
    } else {
      documents = dispatches.filter((dispatch) => {
        const sale = saleMap.get(text(dispatch.sale_book));
        return Boolean(sale) && belongsToFactory(sale!) && inRange(dispatch.dispatch_date);
      }).map((dispatch) => {
        const sale = saleMap.get(text(dispatch.sale_book))!;
        const child = detail(sale, dispatch);
        return {
          name: text(dispatch.name), sale_book: text(sale.name),
          report_date: text(dispatch.dispatch_date), status: statusOf(dispatch),
          buyer: text(dispatch.party), buyer_name: title(parties, dispatch.party),
          broker: text(sale.broker), broker_name: title(brokers, sale.broker),
          transporter: text(dispatch.transporter),
          transporter_name: title(transporters, dispatch.transporter),
          lr_number: text(dispatch.lr_number), challan_number: text(dispatch.challan_number),
          total_bags: number(dispatch.total_bags), total_kgs: number(dispatch.total_kgs),
          children: [child],
        };
      });
    }
    documents.sort((a, b) => text(b.report_date).localeCompare(text(a.report_date)) || text(b.name).localeCompare(text(a.name)));
    const factories = [...new Set(lots.map((lot) => text(lot.factory)).filter(Boolean))].sort();
    return { documents, factories: factoryUser ? [assignedFactory] : factories, is_factory_user: factoryUser, assigned_factory: assignedFactory, total_count: documents.length };
  }, { requireAuth: true });
}
