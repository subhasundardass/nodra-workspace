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

      // Resolve the lot through the scoped ORM before returning any balance.
      await app.orm.getDoc("Lots", lot);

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

    // Prevent direct balance lookups for lots outside the user's factory.
    await app.orm.getDoc("Lots", lot);

    const stockService = new StockService(app.orm);

    return await stockService.stockLocation(lot);
  });

  // Factory Brand
  registry.register(
    "stock.get_factory_brands",
    async (ctx) => {
      const app = await getNodra();

      const factory = String(ctx.args.factory ?? "").trim();

      if (!factory) {
        throw new Error("Factory is required.");
      }

      const rows = await app.orm.getAll("Lots", {
        fields: ["original_brand"],
        filters: {
          factory,
        },
        distinct: true,
        orderBy: "original_brand asc",
      });

      const brands = [
        ...new Set(
          rows
            .map((row) => String(row.original_brand ?? "").trim())
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b));

      return {
        brands,
        total_count: brands.length,
      };
    },
    { requireAuth: true },
  );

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
        from_date?: string;
        to_date?: string;
      };

      const limit = Math.min(Math.max(Number(args.limit ?? 10000), 1), 10000);
      const offset = Math.max(Number(args.offset ?? 0), 0);
      const locationType = args.location_type ?? "Factory";
      const location = String(args.location ?? "All").trim() || "All";
      const fromDate = String(args.from_date ?? "").trim();
      const toDate = String(args.to_date ?? "").trim();

      if (locationType !== "Factory" && locationType !== "Warehouse") {
        throw new Error("Invalid stock location type.");
      }

      if (
        fromDate &&
        toDate &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(toDate) ||
          fromDate > toDate)
      ) {
        throw new Error("Invalid report date range.");
      }

      const sortOrder =
        String(args.sort_order ?? "asc").toLowerCase() === "desc"
          ? "desc"
          : "asc";

      const toDateKey = (value: unknown): string => {
        if (!value) return "";
        if (value instanceof Date) return value.toISOString().slice(0, 10);

        const raw = String(value).trim();
        const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
        if (iso) return iso[1] ?? "";

        const display = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        return display ? `${display[3]}-${display[2]}-${display[1]}` : "";
      };

      const lots = await app.orm.getList("Lots", {
        filters: { docstatus: 51 },
        fields: [
          "id",
          "lot_no",
          "factory",
          "warehouse",
          "original_brand",
          "grade",
          "arrival_date",
          "net_kg_per_bag",
          "remarks",
        ],
        orderBy: `lot_no ${sortOrder}`,
        limit: 10000,
        offset: 0,
      });

      const lotNames = lots
        .map((lot) => String(lot.get("name") ?? "").trim())
        .filter(Boolean);

      const testingRecords = lotNames.length
        ? await app.orm.getList("TeaTesting", {
            filters: {
              lot: ["in", lotNames],
            },
          })
        : [];

      const testingByLot = new Map<
        string,
        {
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
          appearance: String(testing.get("appearance") ?? "").trim(),
          infusion: String(testing.get("infusion") ?? "").trim(),
          liquor: String(testing.get("liquor") ?? "").trim(),
          taste: String(testing.get("taste") ?? "").trim(),
          defects: String(testing.get("defects") ?? "").trim(),
          test_remarks: String(testing.get("test_remarks") ?? "").trim(),
        });
      }

      const factoryLocations = new Set<string>();
      const warehouseLocations = new Set<string>();

      const results = await Promise.all(
        lots.map(async (lot) => {
          const lotName = String(lot.get("name") ?? "").trim();
          if (!lotName) return null;

          const balance = await stockService.getLotStockBalance(lotName);
          const factoryBags = Number(balance.factory_bags ?? 0);
          const warehouseBags = Number(balance.warehouse_bags ?? 0);
          const factoryKgs = Number(balance.factory_quantity ?? 0);
          const warehouseKgs = Number(balance.warehouse_quantity ?? 0);

          const factory = String(lot.get("factory") ?? "").trim();
          const warehouse = String(lot.get("warehouse") ?? "").trim();

          if (factoryBags > 0 && factoryKgs > 0 && factory) {
            factoryLocations.add(factory);
          }
          if (warehouseBags > 0 && warehouseKgs > 0 && warehouse) {
            warehouseLocations.add(warehouse);
          }

          const selectedBags =
            locationType === "Factory" ? factoryBags : warehouseBags;
          const selectedKgs =
            locationType === "Factory" ? factoryKgs : warehouseKgs;
          const selectedLocation =
            locationType === "Factory" ? factory : warehouse;

          if (selectedBags <= 0 || selectedKgs <= 0) return null;
          if (location !== "All" && selectedLocation !== location) return null;

          const rawArrivalDate = lot.get("arrival_date");
          const arrivalDateKey = toDateKey(rawArrivalDate);
          if (fromDate && (!arrivalDateKey || arrivalDateKey < fromDate)) {
            return null;
          }
          if (toDate && (!arrivalDateKey || arrivalDateKey > toDate)) {
            return null;
          }

          const testing = testingByLot.get(lotName);

          return {
            name: lotName,
            lot_id: String(lot.get("id") ?? ""),
            lot_no: String(lot.get("lot_no") ?? lotName),
            factory,
            warehouse,
            original_brand: String(lot.get("original_brand") ?? ""),
            final_brand: testing?.tested_brand ?? "",
            grade: String(lot.get("grade") ?? ""),
            arrival_date: formatDate(
              rawArrivalDate as string | Date | number | null | undefined,
            ),
            liq_test: [testing?.appearance, testing?.infusion, testing?.liquor]
              .filter(Boolean)
              .join(" / "),
            tf: [testing?.taste, testing?.defects, testing?.test_remarks]
              .filter(Boolean)
              .join(" / "),
            remarks: String(lot.get("remarks") ?? ""),
            factory_bags: factoryBags,
            warehouse_bags: warehouseBags,
            factory_quantity: factoryKgs,
            warehouse_quantity: warehouseKgs,
            bags: selectedBags,
            net_kg_per_bag: Number(lot.get("net_kg_per_bag") ?? 0),
            total_kgs: selectedKgs,
          };
        }),
      );

      const documents = results.filter(
        (record): record is NonNullable<typeof record> => record !== null,
      );

      return {
        documents: documents.slice(offset, offset + limit),
        total_count: documents.length,
        limit,
        offset,
        locations: {
          Factory: [...factoryLocations].sort((a, b) => a.localeCompare(b)),
          Warehouse: [...warehouseLocations].sort((a, b) => a.localeCompare(b)),
        },
        totals: {
          bags: documents.reduce((sum, row) => sum + row.bags, 0),
          total_kgs: documents.reduce((sum, row) => sum + row.total_kgs, 0),
        },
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

  /**
   * Retrieves confirmed Lots that currently have available stock.
   *
   * PURPOSE:
   * Provides a reusable inventory API for retrieving Lots available for
   * operations such as Batch Sale, Sale Entry, Stock Transfer and Dispatch.
   *
   * HOW IT WORKS:
   * - Fetches confirmed Lots from the Lots DocType (docstatus: 51).
   * - Applies the requested Lot Master filters.
   * - Retrieves each Lot's current stock balance using
   *   StockService.getLotStockBalance().
   * - Calculates available stock from Factory and Warehouse locations.
   * - Excludes Lots with zero or negative available stock.
   * - Applies stock, date and location filters.
   * - Sorts and paginates the matching results.
   *
   * FILTERS:
   * Lot Master:
   *   factory, warehouse, brand, grade, lot, lot_no
   *
   * Date:
   *   from_date, to_date, date_field
   *
   * Stock Location:
   *   location_type, stock_factory, stock_warehouse
   *
   * Minimum Stock:
   *   min_bags, min_quantity
   *
   * Sorting and Pagination:
   *   sort_by, sort_order, limit, offset
   *
   */

  registry.register(
    "stock.get_available_lots",
    async (ctx) => {
      const app = await getNodra();
      const stockService = new StockService(app.orm);

      const args = (ctx.args ?? {}) as {
        // Apply additional Sale Entry eligibility rules.
        is_sale_eligible?: boolean;

        factory?: string;
        warehouse?: string;
        brand?: string;
        grade?: string;
        lot?: string;
        lot_no?: string;

        from_date?: string;
        to_date?: string;
        date_field?: "arrival_date" | "entry_date";

        location_type?: LocationType;
        stock_factory?: string;
        stock_warehouse?: string;

        min_bags?: number;
        min_quantity?: number;

        sort_by?: string;
        sort_order?: string;

        limit?: number;
        offset?: number;
      };

      const isSaleEligible = args.is_sale_eligible === true;

      const factory = String(args.factory ?? "").trim();
      const warehouse = String(args.warehouse ?? "").trim();

      const brand = String(args.brand ?? "")
        .trim()
        .toLowerCase();
      const grade = String(args.grade ?? "")
        .trim()
        .toLowerCase();

      const lotSearch = String(args.lot ?? args.lot_no ?? "")
        .trim()
        .toLowerCase();

      const fromDate = String(args.from_date ?? "").trim();
      const toDate = String(args.to_date ?? "").trim();

      const dateField =
        args.date_field === "entry_date" ? "entry_date" : "arrival_date";

      const locationType = args.location_type
        ? (String(args.location_type).trim() as LocationType)
        : undefined;

      const stockFactory = String(args.stock_factory ?? "").trim();
      const stockWarehouse = String(args.stock_warehouse ?? "").trim();

      if (
        locationType &&
        locationType !== "Factory" &&
        locationType !== "Warehouse"
      ) {
        throw new Error("Invalid location type.");
      }

      const minBags = Math.max(Number(args.min_bags ?? 0), 0);
      const minQuantity = Math.max(Number(args.min_quantity ?? 0), 0);

      const limit = Math.min(Math.max(Number(args.limit ?? 1000), 1), 10000);

      const offset = Math.max(Number(args.offset ?? 0), 0);

      const sortBy = String(args.sort_by ?? "lot_no").trim();

      const sortOrder =
        String(args.sort_order ?? "asc").toLowerCase() === "desc" ? -1 : 1;

      const getString = (value: unknown) => String(value ?? "").trim();

      const getDate = (value: unknown) => {
        if (!value) return "";

        if (value instanceof Date) {
          return value.toISOString().slice(0, 10);
        }

        return String(value).slice(0, 10);
      };

      // --------------------------------------------------
      // Sale Entry eligibility data
      // Only loaded when is_sale_eligible is true.
      // --------------------------------------------------

      const receiptLots = new Set<string>();
      const activeSaleLots = new Set<string>();

      if (isSaleEligible) {
        // Find Lots that have an initial StockLedger receipt.
        const receipts = await app.orm.getList("StockLedger", {
          filters: {
            voucher_type: "Lots",
            movement_type: "Lot Receipt",
          },
          limit: 10000,
          offset: 0,
        });

        for (const receipt of receipts) {
          const lotName = getString(receipt.get("voucher_no"));

          if (lotName) {
            receiptLots.add(lotName);
          }
        }

        // Find Lots that already have an active SaleBook entry.
        const saleBooks = await app.orm.getList("SaleBook", {
          limit: 10000,
          offset: 0,
        });

        for (const saleBook of saleBooks) {
          const workflowState = getString(
            saleBook.get("workflow_state"),
          ).toLowerCase();

          const docStatus = Number(saleBook.get("docstatus") ?? 0);

          // Ignore cancelled SaleBook entries.
          if (
            workflowState === "cancelled" ||
            docStatus === 2 ||
            docStatus === 98
          ) {
            continue;
          }

          // Single Lot SaleBook.
          const singleLot = getString(saleBook.get("lot"));

          if (singleLot) {
            activeSaleLots.add(singleLot);
          }

          // Batch SaleBook child rows.
          const batchItems = saleBook.get("batch_sale_items");

          if (Array.isArray(batchItems)) {
            for (const item of batchItems) {
              if (!item || typeof item !== "object") {
                continue;
              }

              const row = item as {
                lot?: unknown;
                get?: (field: string) => unknown;
              };

              const lotName = getString(
                typeof row.get === "function" ? row.get("lot") : row.lot,
              );

              if (lotName) {
                activeSaleLots.add(lotName);
              }
            }
          }
        }
      }

      // --------------------------------------------------
      // Fetch confirmed Lots.
      // --------------------------------------------------

      const lots = await app.orm.getList("Lots", {
        filters: {
          docstatus: 51,
        },
        limit: 10000,
        offset: 0,
      });

      const availableLots = [];

      for (const lotDoc of lots) {
        const lotName = getString(lotDoc.get("name") ?? lotDoc.name);

        if (!lotName) continue;

        const lotNo = getString(lotDoc.get("lot_no") ?? lotName);

        const lotFactory = getString(lotDoc.get("factory"));
        const lotWarehouse = getString(lotDoc.get("warehouse"));

        const originalBrand = getString(lotDoc.get("original_brand"));

        const lotGrade = getString(lotDoc.get("grade"));

        // --------------------------------------------------
        // Apply Lot Master filters.
        // --------------------------------------------------

        if (factory && lotFactory !== factory) continue;
        if (warehouse && lotWarehouse !== warehouse) continue;

        if (brand && !originalBrand.toLowerCase().includes(brand)) {
          continue;
        }

        if (grade && !lotGrade.toLowerCase().includes(grade)) {
          continue;
        }

        if (
          lotSearch &&
          !lotName.toLowerCase().includes(lotSearch) &&
          !lotNo.toLowerCase().includes(lotSearch)
        ) {
          continue;
        }

        const lotDate = getDate(lotDoc.get(dateField));

        if (fromDate && (!lotDate || lotDate < fromDate)) {
          continue;
        }

        if (toDate && (!lotDate || lotDate > toDate)) {
          continue;
        }

        // --------------------------------------------------
        // Sale Entry eligibility: registration and sale check.
        // --------------------------------------------------

        if (isSaleEligible) {
          // Lot must have an initial StockLedger receipt.
          if (!receiptLots.has(lotName)) {
            continue;
          }

          // Lot must not already have an active SaleBook entry.
          if (activeSaleLots.has(lotName)) {
            continue;
          }
        }

        // --------------------------------------------------
        // Get current stock from StockLedger.
        // --------------------------------------------------

        const balance = await stockService.getLotStockBalance(lotName);

        // Calculate complete stock balance for eligibility.
        if (isSaleEligible) {
          let allFactoryBags = 0;
          let allFactoryQuantity = 0;
          let allWarehouseBags = 0;
          let allWarehouseQuantity = 0;

          for (const item of balance.locations) {
            if (item.location.location_type === "Factory") {
              allFactoryBags += Number(item.bags ?? 0);
              allFactoryQuantity += Number(item.quantity ?? 0);
            }

            if (item.location.location_type === "Warehouse") {
              allWarehouseBags += Number(item.bags ?? 0);
              allWarehouseQuantity += Number(item.quantity ?? 0);
            }
          }

          // Sale Entry requires available Factory stock.
          if (allFactoryBags <= 0 || allFactoryQuantity <= 0) {
            continue;
          }

          // Sale Entry is not allowed when Warehouse stock exists.
          if (allWarehouseBags > 0 || allWarehouseQuantity > 0) {
            continue;
          }
        }

        // --------------------------------------------------
        // Apply existing stock-location filters.
        // These filters affect returned stock, not eligibility.
        // --------------------------------------------------

        const locations = balance.locations.filter((item) => {
          const type = item.location.location_type;

          if (locationType && type !== locationType) {
            return false;
          }

          if (
            stockFactory &&
            (type !== "Factory" || item.location.factory !== stockFactory)
          ) {
            return false;
          }

          if (
            stockWarehouse &&
            (type !== "Warehouse" || item.location.warehouse !== stockWarehouse)
          ) {
            return false;
          }

          return true;
        });

        let factoryBags = 0;
        let factoryQuantity = 0;
        let warehouseBags = 0;
        let warehouseQuantity = 0;

        for (const item of locations) {
          if (item.location.location_type === "Factory") {
            factoryBags += Number(item.bags ?? 0);
            factoryQuantity += Number(item.quantity ?? 0);
          }

          if (item.location.location_type === "Warehouse") {
            warehouseBags += Number(item.bags ?? 0);
            warehouseQuantity += Number(item.quantity ?? 0);
          }
        }

        const totalBags = factoryBags + warehouseBags;
        const totalKgs = factoryQuantity + warehouseQuantity;

        // Exclude lots without available stock.
        if (totalBags <= 0 || totalKgs <= 0) {
          continue;
        }

        if (totalBags < minBags || totalKgs < minQuantity) {
          continue;
        }

        // --------------------------------------------------
        // Preserve the existing return document structure.
        // --------------------------------------------------

        availableLots.push({
          name: lotName,
          lot: lotName,
          lot_no: lotNo,

          factory: lotFactory,
          warehouse: lotWarehouse,

          original_brand: originalBrand,
          grade: lotGrade,

          arrival_date: getDate(lotDoc.get("arrival_date")),
          entry_date: getDate(lotDoc.get("entry_date")),

          net_kg_per_bag: Number(lotDoc.get("net_kg_per_bag") ?? 0),

          factory_bags: factoryBags,
          factory_quantity: factoryQuantity,

          warehouse_bags: warehouseBags,
          warehouse_quantity: warehouseQuantity,

          bags: totalBags,
          total_kgs: totalKgs,

          locations: locations.map((item) => ({
            location_type: item.location.location_type,
            factory: item.location.factory ?? "",
            warehouse: item.location.warehouse ?? "",
            bags: Number(item.bags ?? 0),
            quantity: Number(item.quantity ?? 0),
          })),
        });
      }

      // --------------------------------------------------
      // Sort results.
      // --------------------------------------------------

      availableLots.sort((a, b) => {
        const aValue = a[sortBy as keyof typeof a];
        const bValue = b[sortBy as keyof typeof b];

        if (typeof aValue === "number" && typeof bValue === "number") {
          return (aValue - bValue) * sortOrder;
        }

        return (
          String(aValue ?? "").localeCompare(String(bValue ?? "")) * sortOrder
        );
      });

      // --------------------------------------------------
      // Preserve the existing response structure.
      // --------------------------------------------------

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
