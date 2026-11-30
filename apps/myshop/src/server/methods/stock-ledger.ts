import type { MethodRegistry } from "nodra";
import { getNodra } from "../nodra-app";
import {
  StockService,
  type StockMovement,
  type LocationType,
} from "../services/stock.service";

export function registerStockLedgerMethods(registry: MethodRegistry): void {
  registry.register(
    "stock.get_lot_balance",
    async (ctx) => {
      const app = await getNodra();
      const lot = String(ctx.args.lot ?? "").trim();

      if (!lot) {
        throw new Error("Lot is required.");
      }

      const stockService = new StockService(app.orm);

      return stockService.getLotStockBalance(lot);
    },
    { requireAuth: true },
  );

  registry.register(
    "stock.post_movement",
    async (ctx) => {
      const app = await getNodra();
      const movement = ctx.args.movement as StockMovement;

      const stockService = new StockService(app.orm);

      await stockService.moveStock(movement);

      return { success: true };
    },
    { requireAuth: true },
  );

  registry.register(
    "stock.get_location_balance",
    async (ctx) => {
      const app = await getNodra();

      const stockService = new StockService(app.orm);

      return stockService.getLocationBalances({
        fromDate: String(ctx.args.from_date ?? ""),
        toDate: String(ctx.args.to_date ?? ""),
        locationType: ctx.args.location_type
          ? (String(ctx.args.location_type) as LocationType)
          : undefined,
      });
    },
    { requireAuth: true },
  );

  registry.register("stock.get_lot_stock_info", async (ctx) => {
    const app = await getNodra();

    const lot = String(ctx.args.lot ?? "").trim();

    if (!lot) {
      throw new Error("Lot is required.");
    }

    const stockService = new StockService(app.orm);

    return await stockService.stockLocation(lot);
  });

  // Stock Report
  // Stock Report
  registry.register(
    "stock.report.index",
    async (ctx) => {
      const app = await getNodra();
      const stockService = new StockService(app.orm);

      const args = (ctx.args ?? {}) as {
        limit?: number;
        offset?: number;
        sort_order?: string;
        location_type?: LocationType;
        location?: string;
      };

      const limit = Math.min(Math.max(Number(args.limit ?? 1000), 1), 10000);

      const offset = Math.max(Number(args.offset ?? 0), 0);

      const sortOrder =
        String(args.sort_order ?? "desc").toLowerCase() === "asc"
          ? "asc"
          : "desc";

      // Fetch confirmed lots.
      const lots = await app.orm.getList("Lots", {
        filters: {
          docstatus: 51,
        },
        orderBy: `entry_date ${sortOrder}`,
        limit: 10000,
        offset: 0,
      });

      const records = await Promise.all(
        lots.map(async (lot) => {
          const lotName = String(lot.get("name") ?? "");

          if (!lotName) {
            return null;
          }

          const balance = await stockService.getLotStockBalance(lotName);

          const factoryBags = Number(balance.factory_bags ?? 0);
          const warehouseBags = Number(balance.warehouse_bags ?? 0);

          const factoryKgs = Number(balance.factory_quantity ?? 0);
          const warehouseKgs = Number(balance.warehouse_quantity ?? 0);

          const totalBags = factoryBags + warehouseBags;
          const totalKgs = factoryKgs + warehouseKgs;

          // Exclude lots with no current stock.
          if (totalBags <= 0 || totalKgs <= 0) {
            return null;
          }

          const factory = String(lot.get("factory") ?? "");
          const warehouse = String(lot.get("warehouse") ?? "");

          // Optional location filtering.
          if (args.location_type === "Factory" && factoryBags <= 0) {
            return null;
          }

          if (args.location_type === "Warehouse" && warehouseBags <= 0) {
            return null;
          }

          const location = String(args.location ?? "").trim();

          if (location && location !== "All") {
            if (args.location_type === "Factory" && factory !== location) {
              return null;
            }

            if (args.location_type === "Warehouse" && warehouse !== location) {
              return null;
            }
          }

          const bags =
            args.location_type === "Factory"
              ? factoryBags
              : args.location_type === "Warehouse"
                ? warehouseBags
                : totalBags;

          const totalKgsForLocation =
            args.location_type === "Factory"
              ? factoryKgs
              : args.location_type === "Warehouse"
                ? warehouseKgs
                : totalKgs;

          return {
            name: lotName,
            lot_no: String(lot.get("lot_no") ?? lotName),
            factory,
            warehouse,
            brand: String(lot.get("original_brand") ?? ""),
            grade: String(lot.get("grade") ?? ""),
            bags,
            net_kg_per_bag: Number(lot.get("net_kg_per_bag") ?? 0),
            total_kgs: totalKgsForLocation,
          };
        }),
      );

      const documents = records.filter(
        (record): record is NonNullable<typeof record> => record !== null,
      );

      const totalCount = documents.length;

      return {
        documents: documents.slice(offset, offset + limit),
        total_count: totalCount,
        limit,
        offset,
      };
    },
    { requireAuth: true },
  );
}
