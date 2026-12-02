import type { MethodRegistry } from "nodra";
import { getNodra } from "../nodra-app";
import {
  StockService,
  type StockMovement,
  type LocationType,
  StockLocation,
} from "../services/stock.service";
import { formatDate } from "@/lib/format";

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

  registry.register(
    "stock.report.index",
    async (ctx) => {
      const app = await getNodra();
      const stockService = new StockService(app.orm);

      const args = (ctx.args ?? {}) as {
        limit?: number;
        offset?: number;
        sort_order?: string;
      };

      const limit = Math.min(Math.max(Number(args.limit ?? 1000), 1), 10000);
      const offset = Math.max(Number(args.offset ?? 0), 0);

      const sortOrder =
        String(args.sort_order ?? "asc").toLowerCase() === "desc"
          ? "desc"
          : "asc";

      // Fetch confirmed lots.
      const lots = await app.orm.getList("Lots", {
        filters: { docstatus: 51 },
        orderBy: `lot_no ${sortOrder}`,
        limit: 10000,
        offset: 0,
      });

      // Fetch Tea Testing records.
      const testingRecords = await app.orm.getList("TeaTesting", {
        limit: 10000,
        offset: 0,
      });

      // Index Tea Testing records by Lot.
      const testingByLot = new Map<
        string,
        {
          tested_grade: string;
          tested_brand: string;
          appearance: string;
          infusion: string;
          liquor: string;
          taste: string;
          defects: string;
          test_remarks: string;
        }
      >();

      for (const testing of testingRecords) {
        const lotName = String(testing.get("lot") ?? "").trim();

        if (!lotName) continue;

        testingByLot.set(lotName, {
          tested_brand: String(testing.get("tested_brand") ?? "").trim(),
          tested_grade: String(testing.get("tested_grade") ?? "").trim(),
          appearance: String(testing.get("appearance") ?? "").trim(),
          infusion: String(testing.get("infusion") ?? "").trim(),
          liquor: String(testing.get("liquor") ?? "").trim(),
          taste: String(testing.get("taste") ?? "").trim(),
          defects: String(testing.get("defects") ?? "").trim(),
          test_remarks: String(testing.get("test_remarks") ?? "").trim(),
        });
      }

      // Build stock report rows.
      const results = await Promise.all(
        lots.map(async (lot) => {
          const lotName = String(lot.get("name") ?? "").trim();

          if (!lotName) return null;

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

          const testing = testingByLot.get(lotName);

          const rawArrivalDate = lot.get("arrival_date");

          return {
            name: lotName,
            lot_no: String(lot.get("lot_no") ?? lotName),

            factory: String(lot.get("factory") ?? "").trim(),
            warehouse: String(lot.get("warehouse") ?? "").trim(),

            original_brand: String(lot.get("original_brand") ?? ""),
            final_brand: testing?.tested_brand ?? "",
            grade: String(lot.get("grade") ?? ""),

            arrival_date: formatDate(
              rawArrivalDate as string | Date | number | null | undefined,
            ),

            // APP / INF / LIQ observations.
            liq_test: [testing?.appearance, testing?.infusion, testing?.liquor]
              .filter(Boolean)
              .join(" / "),

            // Taste / Defects / Testing Remarks.
            tf: [testing?.taste, testing?.defects, testing?.test_remarks]
              .filter(Boolean)
              .join(" / "),

            // Remarks from Lot Master.
            remarks: String(lot.get("remarks") ?? ""),

            // Per-location stock balances.
            factory_bags: factoryBags,
            warehouse_bags: warehouseBags,
            factory_quantity: factoryKgs,
            warehouse_quantity: warehouseKgs,

            // Combined stock.
            bags: totalBags,
            net_kg_per_bag: Number(lot.get("net_kg_per_bag") ?? 0),
            total_kgs: totalKgs,
          };
        }),
      );

      const documents = results.filter(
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

  // Available Lots for Transfer
  registry.register(
    "stock.transfer.available_lots",
    async (ctx) => {
      const app = await getNodra();
      const stockService = new StockService(app.orm);

      const args = (ctx.args ?? {}) as {
        location_type?: string;
        factory?: string;
        warehouse?: string;
        limit?: number;
        offset?: number;
      };

      const locationType = String(
        args.location_type ?? "",
      ).trim() as LocationType;
      const factory = String(args.factory ?? "").trim();
      const warehouse = String(args.warehouse ?? "").trim();

      if (locationType === "Factory" && !factory) {
        throw new Error("Factory is required.");
      }

      if (locationType === "Warehouse" && !warehouse) {
        throw new Error("Warehouse is required.");
      }

      if (locationType !== "Factory" && locationType !== "Warehouse") {
        throw new Error("Invalid location type.");
      }

      const limit = Math.min(Math.max(Number(args.limit ?? 1000), 1), 10000);
      const offset = Math.max(Number(args.offset ?? 0), 0);

      // Fetch confirmed Lots.
      const lots = await app.orm.getList("Lots", {
        filters: { docstatus: 51 },
      });

      const availableLots = [];

      for (const lotDoc of lots) {
        const lotName = String(lotDoc.name ?? "").trim();

        if (!lotName) continue;

        const balance = await stockService.getLotStockBalance(lotName);

        const locationBalance = balance.locations.find((item) => {
          if (locationType === "Factory") {
            return (
              item.location.location_type === "Factory" &&
              item.location.factory === factory
            );
          }

          return (
            item.location.location_type === "Warehouse" &&
            item.location.warehouse === warehouse
          );
        });

        if (
          !locationBalance ||
          locationBalance.bags <= 0 ||
          locationBalance.quantity <= 0
        ) {
          continue;
        }

        availableLots.push({
          lot: lotName,
          lot_no: String(lotDoc.get("lot_no") ?? lotName),
          available_bags: locationBalance.bags,
          available_quantity: locationBalance.quantity,
          net_kg_per_bag: Number(lotDoc.get("net_kg_per_bag") ?? 0),
        });
      }

      return {
        documents: availableLots.slice(offset, offset + limit),
        total_count: availableLots.length,
        limit,
        offset,
      };
    },
    { requireAuth: true },
  );
}
