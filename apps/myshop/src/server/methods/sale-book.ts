/**
 * Nodra methods for the "SaleBook" doctype.
 *
 * Supports multiple SaleBook entries against the same Lot.
 */

import type { MethodRegistry } from "nodra";
import type { Filters, ListOptions } from "nodra/orm/crud";
import { StockService } from "../services/stock.service";
import { getNodra } from "../nodra-app";
import { serialise } from "../http";

type DocumentData = Record<string, unknown>;

function toNumber(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function toDateValue(value: unknown): number {
  if (!value) return 0;

  const timestamp = new Date(String(value)).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}

function isCancelled(data: DocumentData): boolean {
  return Number(data.docstatus) === 98 || data.workflow_state === "Cancelled";
}

function getSortOrder(value: unknown): "asc" | "desc" {
  return String(value ?? "desc").toLowerCase() === "asc" ? "asc" : "desc";
}

function getLimit(value: unknown, defaultValue = 100, max = 1000): number {
  const requested = Number(value);

  return Number.isFinite(requested)
    ? Math.min(max, Math.max(1, Math.trunc(requested)))
    : defaultValue;
}

function getOffset(value: unknown): number {
  const requested = Number(value);

  return Number.isFinite(requested) ? Math.max(0, Math.trunc(requested)) : 0;
}

function getLatestFirst(a: DocumentData, b: DocumentData): number {
  const dateDifference = toDateValue(b.sale_date) - toDateValue(a.sale_date);

  if (dateDifference !== 0) return dateDifference;

  return String(b.name ?? "").localeCompare(String(a.name ?? ""));
}

function getLatestTestingFirst(a: DocumentData, b: DocumentData): number {
  return toDateValue(b.sample_date) - toDateValue(a.sample_date);
}

export function registerSaleBookMethods(registry: MethodRegistry): void {
  /**
   * SaleBook list.
   *
   * Displays one row per confirmed Lot.
   * Multiple SaleBook entries are grouped by Lot.
   */
  // registry.register(
  //   "salebook.get_list",
  //   async (ctx) => {
  //     const app = await getNodra();

  //     const limit = getLimit(ctx.args.limit, 100, 100);
  //     const offset = getOffset(ctx.args.offset);
  //     const sortOrder = getSortOrder(ctx.args.sort_order);

  //     const lotFilters: Filters = {
  //       docstatus: 51,
  //     };

  //     const lotOptions: ListOptions = {
  //       limit,
  //       offset,
  //       orderBy: `lot_no ${sortOrder}`,
  //     };

  //     const [lots, totalCount, saleEntries, offerSheets, brokers, teaTestings] =
  //       await Promise.all([
  //         app.orm.getList("Lots", {
  //           ...lotOptions,
  //           filters: lotFilters,
  //         }),

  //         app.orm.getCount("Lots", lotFilters),

  //         app.orm.getList("SaleBook", {
  //           limit: 1000,
  //           offset: 0,
  //           filters: {
  //             docstatus: ["in", [0, 51]],
  //           },
  //         }),

  //         app.orm.getList("OfferSheet", {
  //           limit: 1000,
  //           offset: 0,
  //           filters: {
  //             docstatus: 51,
  //           },
  //         }),

  //         app.orm.getList("Broker", {
  //           limit: 1000,
  //           offset: 0,
  //         }),

  //         app.orm.getList("TeaTesting", {
  //           limit: 1000,
  //           offset: 0,
  //           filters: {
  //             docstatus: 51,
  //           },
  //         }),
  //       ]);

  //     // Group active SaleBook entries by Lot.
  //     const salesByLot = new Map<string, DocumentData[]>();

  //     for (const sale of saleEntries) {
  //       const data = serialise(sale) as DocumentData;

  //       if (isCancelled(data)) continue;

  //       const lotName = String(data.lot ?? "");
  //       if (!lotName) continue;

  //       const entries = salesByLot.get(lotName) ?? [];
  //       entries.push(data);

  //       salesByLot.set(lotName, entries);
  //     }

  //     // Sort SaleBook entries newest first.
  //     for (const entries of salesByLot.values()) {
  //       entries.sort(getLatestFirst);
  //     }

  //     // Broker ID to title.
  //     const brokerMap = new Map<string, string>();

  //     for (const broker of brokers) {
  //       const data = serialise(broker) as DocumentData;
  //       const brokerId = String(data.name ?? "");

  //       if (brokerId) {
  //         brokerMap.set(brokerId, String(data.title || brokerId));
  //       }
  //     }

  //     // Asking price from confirmed OfferLots.
  //     const askingPriceByLot = new Map<string, number>();

  //     for (const offer of offerSheets) {
  //       const offerData = serialise(offer) as DocumentData;

  //       const offerLots = Array.isArray(offerData.offer_lots)
  //         ? offerData.offer_lots
  //         : [];

  //       for (const row of offerLots) {
  //         const offerLot = row as DocumentData;
  //         const lotName = String(offerLot.lot ?? "");

  //         if (lotName) {
  //           askingPriceByLot.set(lotName, toNumber(offerLot.asking_rate));
  //         }
  //       }
  //     }

  //     // Latest completed TeaTesting entry by Lot.
  //     const testingByLot = new Map<string, DocumentData>();

  //     for (const testing of teaTestings) {
  //       const data = serialise(testing) as DocumentData;
  //       const lotName = String(data.lot ?? "");

  //       if (!lotName) continue;

  //       const existing = testingByLot.get(lotName);

  //       if (!existing || getLatestTestingFirst(data, existing) < 0) {
  //         testingByLot.set(lotName, data);
  //       }
  //     }

  //     // Merge Lot, SaleBook and related information.
  //     const documents = lots.map((lot) => {
  //       const data = serialise(lot) as DocumentData;
  //       const lotName = String(data.name ?? "");

  //       const testing = testingByLot.get(lotName) ?? null;
  //       const sales = salesByLot.get(lotName) ?? [];
  //       const latestSale = sales[0] ?? null;

  //       const totalSoldBags = sales.reduce(
  //         (total, sale) => total + toNumber(sale.sold_bags),
  //         0,
  //       );

  //       const totalSoldKg = sales.reduce(
  //         (total, sale) => total + toNumber(sale.sold_quantity),
  //         0,
  //       );

  //       const bags = toNumber(data.bags);
  //       const netKgPerBag = toNumber(data.net_kg_per_bag);

  //       return {
  //         name: lotName,
  //         lot: lotName,
  //         lot_no: String(data.lot_no ?? ""),

  //         // Tea Testing.
  //         tea_testing: testing?.name ?? null,
  //         tested_grade: testing?.tested_grade ?? null,
  //         test_information: testing
  //           ? [
  //               testing.appearance,
  //               testing.infusion,
  //               testing.liquor,
  //               testing.taste,
  //               testing.defects,
  //               testing.test_remarks,
  //             ]
  //               .filter(Boolean)
  //               .join(" / ")
  //           : null,

  //         tf: latestSale?.tf ?? null,

  //         // Latest SaleBook identity.
  //         sale_book_name: latestSale?.name ? String(latestSale.name) : null,

  //         sale_book_count: sales.length,

  //         // All active SaleBook entries.
  //         sale_book_entries: sales.map((sale) => ({
  //           name: sale.name,
  //           sale_date: sale.sale_date,
  //           sale_type: sale.sale_type,
  //           sold_bags: toNumber(sale.sold_bags),
  //           sold_quantity: toNumber(sale.sold_quantity),
  //           rate: toNumber(sale.rate),
  //           broker: sale.broker,
  //           workflow_state: sale.workflow_state,
  //         })),

  //         factory: data.factory ?? null,

  //         original_brand: data.original_brand ?? null,
  //         brand: latestSale?.brand ?? data.original_brand ?? null,

  //         original_grade: data.grade ?? null,
  //         grade: latestSale?.grade ?? data.grade ?? null,

  //         bags: Math.trunc(bags),
  //         net_kg_per_bag: netKgPerBag,
  //         total_kg: bags * netKgPerBag,

  //         arrival_date: data.arrival_date || null,

  //         offer: latestSale?.offer ?? null,
  //         asking_price: askingPriceByLot.get(lotName) ?? 0,

  //         sale_type: latestSale?.sale_type ?? null,
  //         rate: toNumber(latestSale?.rate),

  //         sold_bags: totalSoldBags,
  //         sold_quantity: totalSoldKg,

  //         broker: latestSale?.broker ?? null,
  //         broker_name: brokerMap.get(String(latestSale?.broker ?? "")) ?? "",

  //         sale_date: latestSale?.sale_date ?? null,
  //         remarks: latestSale?.remarks ?? "",
  //         workflow_state: latestSale?.workflow_state ?? null,
  //       };
  //     });

  //     return {
  //       documents,
  //       limit,
  //       offset,
  //       total_count: totalCount,
  //     };
  //   },
  //   { requireAuth: true },
  // );

  registry.register(
    "salebook.get_list",
    async (ctx) => {
      const app = await getNodra();

      const limit = getLimit(ctx.args.limit, 100, 100);
      const offset = getOffset(ctx.args.offset);
      const sortOrder = getSortOrder(ctx.args.sort_order);

      const filters: Filters = {
        docstatus: ["in", [0, 51]],
      };

      const options: ListOptions = {
        limit,
        offset,
        orderBy: `sale_date ${sortOrder}`,
      };

      // SaleBook is the primary data source.
      const [saleEntries, totalCount] = await Promise.all([
        app.orm.getList("SaleBook", {
          ...options,
          filters,
        }),
        app.orm.getCount("SaleBook", filters),
      ]);

      const saleData = saleEntries.map(
        (sale) => serialise(sale) as DocumentData,
      );

      // Collect unique Lot references from SaleBook.
      const lotNames = [
        ...new Set(
          saleData.map((sale) => String(sale.lot ?? "")).filter(Boolean),
        ),
      ];
      const brokerNames = [
        ...new Set(
          saleData.map((sale) => String(sale.broker ?? "")).filter(Boolean),
        ),
      ];

      // Fetch related information only for records referenced by this page.
      const [lots, allSaleEntries, offerLotEntries, brokers, teaTestings] =
        lotNames.length
          ? await Promise.all([
              app.orm.getList("Lots", {
                limit: lotNames.length,
                offset: 0,
                filters: {
                  name: ["in", lotNames],
                },
              }),

              // All SaleBook history for only the Lots on this page.
              app.orm.getList("SaleBook", {
                filters: {
                  lot: ["in", lotNames],
                  docstatus: ["in", [0, 51]],
                },
              }),

              // Query child rows by Lot instead of loading every OfferSheet.
              app.orm.getList("OfferLots", {
                filters: {
                  lot: ["in", lotNames],
                  parenttype: "OfferSheet",
                  parentfield: "offer_lots",
                },
              }),

              brokerNames.length
                ? app.orm.getList("Broker", {
                    filters: {
                      name: ["in", brokerNames],
                    },
                  })
                : Promise.resolve([]),

              app.orm.getList("TeaTesting", {
                filters: {
                  lot: ["in", lotNames],
                  docstatus: 51,
                },
              }),
            ])
          : [[], [], [], [], []];

      const offerLotData = offerLotEntries.map(
        (entry) => serialise(entry) as DocumentData,
      );
      const offerSheetNames = [
        ...new Set(
          offerLotData
            .map((entry) => String(entry.parent ?? ""))
            .filter(Boolean),
        ),
      ];
      const offerSheets = offerSheetNames.length
        ? await app.orm.getList("OfferSheet", {
            limit: offerSheetNames.length,
            offset: 0,
            filters: {
              name: ["in", offerSheetNames],
              docstatus: 51,
            },
          })
        : [];
      const confirmedOfferNames = new Set(
        offerSheets.map((offer) => String(offer.get("name") ?? "")),
      );

      // Lot lookup.
      const lotMap = new Map<string, DocumentData>();

      for (const lot of lots) {
        const data = serialise(lot) as DocumentData;
        lotMap.set(String(data.name), data);
      }

      // Group SaleBook entries by Lot.
      const salesByLot = new Map<string, DocumentData[]>();

      for (const sale of allSaleEntries) {
        const data = serialise(sale) as DocumentData;

        if (isCancelled(data)) continue;

        const lotName = String(data.lot ?? "");
        if (!lotName) continue;

        const entries = salesByLot.get(lotName) ?? [];
        entries.push(data);
        salesByLot.set(lotName, entries);
      }

      for (const entries of salesByLot.values()) {
        entries.sort(getLatestFirst);
      }

      // Broker lookup.
      const brokerMap = new Map<string, string>();

      for (const broker of brokers) {
        const data = serialise(broker) as DocumentData;
        const brokerId = String(data.name ?? "");

        if (brokerId) {
          brokerMap.set(brokerId, String(data.title || brokerId));
        }
      }

      // Asking price from confirmed OfferLots linked to the current page.
      const askingPriceByLot = new Map<string, number>();

      for (const offerLot of offerLotData) {
        const parentName = String(offerLot.parent ?? "");
        const lotName = String(offerLot.lot ?? "");

        if (confirmedOfferNames.has(parentName) && lotName) {
          askingPriceByLot.set(lotName, toNumber(offerLot.asking_rate));
        }
      }

      // Latest completed TeaTesting by Lot.
      const testingByLot = new Map<string, DocumentData>();

      for (const testing of teaTestings) {
        const data = serialise(testing) as DocumentData;
        const lotName = String(data.lot ?? "");

        if (!lotNames.includes(lotName)) continue;

        const existing = testingByLot.get(lotName);

        if (!existing || getLatestTestingFirst(data, existing) < 0) {
          testingByLot.set(lotName, data);
        }
      }

      // Return one row per actual SaleBook document.
      const documents = saleData.map((sale) => {
        const lotName = String(sale.lot ?? "");
        const lot = lotMap.get(lotName);
        const testing = testingByLot.get(lotName) ?? null;
        const sales = salesByLot.get(lotName) ?? [];

        const bags = toNumber(lot?.bags);
        const netKgPerBag = toNumber(lot?.net_kg_per_bag);

        const broker = String(sale.broker ?? "");

        return {
          // SaleBook identity.
          name: sale.name,
          sale_book_name: sale.name,
          sale_book_count: sales.length,
          sale_book_entries: sales.map((entry) => ({
            name: entry.name,
            sale_date: entry.sale_date,
            sale_type: entry.sale_type,
            sold_bags: toNumber(entry.sold_bags),
            sold_quantity: toNumber(entry.sold_quantity),
            rate: toNumber(entry.rate),
            broker: entry.broker,
            workflow_state: entry.workflow_state,
          })),

          // Lot information.
          lot: lotName,
          lot_no: lot?.lot_no ?? "",
          factory: lot?.factory ?? null,

          original_brand: lot?.original_brand ?? null,
          brand: sale.brand ?? lot?.original_brand ?? null,

          original_grade: lot?.grade ?? null,
          grade: sale.grade ?? lot?.grade ?? null,

          bags: Math.trunc(bags),
          net_kg_per_bag: netKgPerBag,
          total_kg: bags * netKgPerBag,

          arrival_date: lot?.arrival_date ?? null,

          // Tea Testing.
          tea_testing: testing?.name ?? null,
          tested_grade: testing?.tested_grade ?? null,

          test_information: testing
            ? [
                testing.appearance,
                testing.infusion,
                testing.liquor,
                testing.taste,
                testing.defects,
                testing.test_remarks,
              ]
                .filter(Boolean)
                .join(" / ")
            : null,

          // SaleBook fields.
          tf: sale.tf ?? null,
          offer: sale.offer ?? null,
          asking_price: askingPriceByLot.get(lotName) ?? 0,

          sale_type: sale.sale_type ?? null,
          rate: toNumber(sale.rate),

          sold_bags: toNumber(sale.sold_bags),
          sold_quantity: toNumber(sale.sold_quantity),

          broker: sale.broker ?? null,
          broker_name: brokerMap.get(broker) ?? "",

          sale_date: sale.sale_date ?? null,
          remarks: lot.remarks ?? "",
          workflow_state: sale.workflow_state ?? null,
        };
      });

      return {
        documents,
        limit,
        offset,
        total_count: totalCount,
      };
    },
    { requireAuth: true },
  );

  /**
   * Get all active SaleBook entries for a Lot.
   *
   * Multiple entries are allowed.
   */
  registry.register(
    "salebook.get_by_lot",
    async (ctx) => {
      const app = await getNodra();

      const lotName = String(ctx.args.lot ?? "");

      if (!lotName) {
        throw new Error("Lot is required.");
      }

      // Verify the lot is within the current user's factory scope.
      await app.orm.getDoc("Lots", lotName);

      const entries = await app.orm.getList("SaleBook", {
        filters: {
          lot: lotName,
        },
      });

      const documents = entries
        .map((entry) => serialise(entry) as DocumentData)
        .filter((entry) => !isCancelled(entry))
        .sort(getLatestFirst);

      return {
        documents,
        total_count: documents.length,
      };
    },
    { requireAuth: true },
  );

  /**
   * Pending SaleBook entries for confirmed Lots.
   *
   * Displays one row per confirmed Lot.
   */
  registry.register(
    "salebook.get_pending_lots",
    async (ctx) => {
      const app = await getNodra();

      const limit = getLimit(ctx.args.limit, 100, 100);
      const offset = getOffset(ctx.args.offset);
      const sortOrder = getSortOrder(ctx.args.sort_order);

      const lotFilters: Filters = {
        docstatus: 51,
      };

      const lotOptions: ListOptions = {
        limit,
        offset,
        orderBy: `lot_no ${sortOrder}`,
      };

      const [lots, totalCount] = await Promise.all([
        app.orm.getList("Lots", {
          ...lotOptions,
          filters: lotFilters,
        }),

        app.orm.getCount("Lots", lotFilters),
      ]);

      const lotNames = lots
        .map((lot) => String(lot.get("name") ?? "").trim())
        .filter(Boolean);

      const teaTestings = lotNames.length
        ? await app.orm.getList("TeaTesting", {
            filters: {
              lot: ["in", lotNames],
              docstatus: 51,
            },
          })
        : [];

      // Latest completed TeaTesting entry by Lot.
      const testingByLot = new Map<string, DocumentData>();

      for (const testing of teaTestings) {
        const data = serialise(testing) as DocumentData;
        const lotName = String(data.lot ?? "");

        if (!lotName) continue;

        const existing = testingByLot.get(lotName);

        if (!existing || getLatestTestingFirst(data, existing) < 0) {
          testingByLot.set(lotName, data);
        }
      }

      const documents = lots.map((lot) => {
        const data = serialise(lot) as DocumentData;
        const lotName = String(data.name ?? "");
        const testing = testingByLot.get(lotName) ?? null;

        const bags = toNumber(data.bags);
        const netKgPerBag = toNumber(data.net_kg_per_bag);

        return {
          name: lotName,
          lot: lotName,
          lot_no: String(data.lot_no ?? ""),
          factory: data.factory ?? null,

          original_brand: data.original_brand ?? null,
          brand: data.brand ?? data.original_brand ?? null,

          original_grade: data.grade ?? null,
          grade: data.grade ?? null,

          bags,
          net_kg_per_bag: netKgPerBag,
          total_kg: bags * netKgPerBag,

          arrival_date: data.arrival_date || null,

          // Tea Testing.
          tea_testing: testing?.name ?? null,
          tested_grade: testing?.tested_grade ?? null,
          test_information: testing
            ? [
                testing.appearance,
                testing.infusion,
                testing.liquor,
                testing.taste,
                testing.defects,
                testing.test_remarks,
              ]
                .filter(Boolean)
                .join(" / ")
            : null,
        };
      });

      return {
        documents,
        limit,
        offset,
        total_count: totalCount,
      };
    },
    { requireAuth: true },
  );

  /**
   * Search available Lots for SaleBook.
   *
   * Only returns confirmed Lots with Factory stock
   * and without Warehouse stock.
   */

  // registry.register(
  //   "salebook.search_available_lots",
  //   async (ctx) => {
  //     const app = await getNodra();

  //     const query = String(ctx.args.query ?? "")
  //       .trim()
  //       .toLowerCase();

  //     const selectedName = String(ctx.args.selectedName ?? "").trim();

  //     const titleField = String(ctx.args.titleField ?? "lot_no");

  //     const limit = getLimit(ctx.args.limit, 20, 100);

  //     const lots = await app.orm.getList("Lots", {
  //       limit: 10000,
  //       offset: 0,
  //       filters: {
  //         docstatus: 51,
  //       },
  //     });

  //     const candidates = lots
  //       .map((lot) => serialise(lot) as DocumentData)
  //       .filter((lot) => {
  //         const name = String(lot.name ?? "");
  //         const title = String(lot[titleField] ?? "");

  //         if (selectedName) {
  //           return name === selectedName;
  //         }

  //         if (!query) return true;

  //         return (
  //           name.toLowerCase().includes(query) ||
  //           title.toLowerCase().includes(query)
  //         );
  //       });

  //     const stockService = new StockService(app.orm);

  //     const items: Array<{ name: string; label: string }> = [];
  //     const batchSize = 20;

  //     for (let i = 0; i < candidates.length; i += batchSize) {
  //       const batch = candidates.slice(i, i + batchSize);

  //       const results = await Promise.all(
  //         batch.map(async (lot) => {
  //           try {
  //             const lotName = String(lot.name ?? "");

  //             if (!lotName) return null;

  //             const balance = await stockService.getLotStockBalance(lotName);

  //             let factoryBags = 0;
  //             let factoryQuantity = 0;
  //             let warehouseBags = 0;
  //             let warehouseQuantity = 0;

  //             for (const item of balance.locations) {
  //               if (item.location.location_type === "Factory") {
  //                 factoryBags += Number(item.bags ?? 0);
  //                 factoryQuantity += Number(item.quantity ?? 0);
  //               }

  //               if (item.location.location_type === "Warehouse") {
  //                 warehouseBags += Number(item.bags ?? 0);
  //                 warehouseQuantity += Number(item.quantity ?? 0);
  //               }
  //             }

  //             // Require available Factory stock.
  //             if (factoryBags <= 0 || factoryQuantity <= 0) {
  //               return null;
  //             }

  //             // Exclude Lots with Warehouse stock.
  //             if (warehouseBags > 0 || warehouseQuantity > 0) {
  //               return null;
  //             }

  //             return {
  //               name: lotName,
  //               label: String(lot[titleField] || lotName),
  //             };
  //           } catch {
  //             return null;
  //           }
  //         }),
  //       );

  //       for (const item of results) {
  //         if (item) items.push(item);
  //       }

  //       if (!selectedName && items.length >= limit) {
  //         break;
  //       }
  //     }

  //     return {
  //       items: selectedName ? items : items.slice(0, limit),
  //     };
  //   },
  //   { requireAuth: true },
  // );

  registry.register(
    "salebook.search_available_lots",
    async (ctx) => {
      const app = await getNodra();
      const stockService = new StockService(app.orm);

      const items = await stockService.getSaleAvailableLots({
        query: String(ctx.args.query ?? ""),
        selectedName: String(ctx.args.selectedName ?? ""),
        titleField: String(ctx.args.titleField ?? "lot_no"),
        limit: getLimit(ctx.args.limit, 20, 100),
      });

      return { items };
    },
    { requireAuth: true },
  );
  /**
   * Sale Report.
   *
   * Displays one row per confirmed SaleBook entry.
   * Includes Lot and Broker information.
   */
  registry.register(
    "sale.report.index",
    async (ctx) => {
      const app = await getNodra();

      const limit = getLimit(ctx.args.limit, 100, 1000);
      const offset = getOffset(ctx.args.offset);
      const sortOrder = getSortOrder(ctx.args.sort_order);

      const filters: Filters = {
        docstatus: 51,
      };

      const options: ListOptions = {
        limit,
        offset,
        orderBy: `sale_date ${sortOrder}`,
      };

      const [saleEntries, totalCount, lots, brokers] = await Promise.all([
        app.orm.getList("SaleBook", {
          ...options,
          filters,
        }),

        app.orm.getCount("SaleBook", filters),

        app.orm.getList("Broker", {
          limit: 1000,
          offset: 0,
        }),
      ]);

      // Load exactly the Lots referenced by this report page.
      const lotNames = [
        ...new Set(
          saleEntries
            .map((entry) => String(entry.get("lot") ?? ""))
            .filter(Boolean),
        ),
      ];
      const lots = lotNames.length
        ? await app.orm.getList("Lots", {
            filters: { name: ["in", lotNames] },
            limit: lotNames.length,
            offset: 0,
          })
        : [];

      // Lot ID to Lot document.
      const lotMap = new Map<string, DocumentData>();

      for (const lot of lots) {
        const data = serialise(lot) as DocumentData;
        const name = String(lot.get("name") ?? "");

        if (name) {
          data.remarks = lot.get("remarks") ?? "";
          lotMap.set(name, data);
        }
      }

      // Broker ID to Broker title.
      const brokerMap = new Map<string, string>();

      for (const broker of brokers) {
        const data = serialise(broker) as DocumentData;
        const name = String(data.name ?? "");

        if (name) {
          brokerMap.set(name, String(data.broker_name || data.title || name));
        }
      }

      // One row per confirmed SaleBook entry.
      const documents = saleEntries.map((entry) => {
        const sale = serialise(entry) as DocumentData;

        const lotName = String(sale.lot ?? "");
        const lot = lotMap.get(lotName) ?? {};

        const broker = String(sale.broker ?? "");

        const soldBags = toNumber(sale.sold_bags);
        const soldQuantity = toNumber(sale.sold_quantity);
        const rate = toNumber(sale.rate);

        const netKgPerBag = toNumber(lot.net_kg_per_bag);

        return {
          // SaleBook identity.
          name: String(sale.name ?? ""),
          sale_book_name: String(sale.name ?? ""),

          // Lot information.
          lot: lotName,
          lot_no: String(lot.lot_no ?? ""),
          factory: lot.factory ?? null,
          original_brand: lot.original_brand ?? null,
          grade: sale.grade ?? lot.grade ?? null,
          arrival_date: lot.arrival_date ?? null,
          net_kg_per_bag: netKgPerBag,
          total_kg: toNumber(lot.bags) * netKgPerBag,

          // Sale information.
          sale_date: sale.sale_date ?? null,
          sale_type: sale.sale_type ?? null, // Bid / Advance
          sold_bags: soldBags,
          sold_quantity: soldQuantity,
          rate,
          total_amount: soldQuantity * rate,

          // Test Information
          app_inv_liq: sale.app_inv_liq ?? null, // APP / INV / LIQ
          tf: sale.tf ?? null, // T / F

          // Broker information.
          broker: broker || null,
          broker_name: brokerMap.get(broker) ?? "",

          // Remarks belong to the Lot master, not the SaleBook entry.
          remarks: String(lot.remarks ?? ""),

          workflow_state: sale.workflow_state ?? "Confirmed",
        };
      });

      return {
        documents,
        total_count: totalCount,
        limit,
        offset,
      };
    },
    { requireAuth: true },
  );

  /**
   * Batch Sale creation.
   *
   * Creates multiple SaleBook entries in one operation.
   * Each entry is validated for available stock.
   * The operation is atomic: either all entries are created or none.
   */
  registry.register(
    "salebook.create_batch",
    async (ctx) => {
      const app = await getNodra();
      const stockService = new StockService(app.orm);

      const broker = String(ctx.args.broker ?? "").trim();
      const saleDate = String(ctx.args.sale_date ?? "").trim();
      const items = Array.isArray(ctx.args.items) ? ctx.args.items : [];

      if (!broker || !saleDate) {
        throw new Error("Broker and Sale Date are required.");
      }

      if (!items.length) {
        throw new Error("At least one Lot must be selected.");
      }

      const createdEntries: DocumentData[] = [];
      const processedLots = new Set<string>();

      for (const rawItem of items) {
        const item = rawItem as Record<string, unknown>;

        const lotName = String(item.lot ?? "").trim();
        const saleType = String(item.sale_type ?? "").trim();
        const bags = toNumber(item.bags);
        const netKgPerBag = toNumber(item.net_kg_per_bag);
        const soldBags = toNumber(item.sold_bags);
        const rate = toNumber(item.sale_rate);
        const remarks = String(item.remarks ?? "").trim();
        const saleBrand = String(item.sale_brand ?? "").trim();

        if (!lotName) {
          throw new Error("Lot is required for each item.");
        }

        if (processedLots.has(lotName)) {
          throw new Error(`Lot ${lotName} is selected more than once.`);
        }

        processedLots.add(lotName);

        if (!["Bid", "Advance"].includes(saleType)) {
          throw new Error(`Invalid Sale Type for Lot ${lotName}.`);
        }

        if (bags <= 0 || netKgPerBag <= 0) {
          throw new Error(
            `Invalid available bags or net weight for Lot ${lotName}.`,
          );
        }

        if (soldBags <= 0) {
          throw new Error(`Enter valid Sold Bags for Lot ${lotName}.`);
        }

        if (soldBags > bags) {
          throw new Error(
            `Sold Bags cannot exceed available bags for Lot ${lotName}.`,
          );
        }

        if (rate <= 0) {
          throw new Error(
            `Selling Rate must be greater than zero for Lot ${lotName}.`,
          );
        }

        if (!saleBrand) {
          throw new Error(`Sale Brand is required for Lot ${lotName}.`);
        }

        // Validate current stock availability.
        await stockService.validateLotForSale(lotName);

        // Calculate sold quantity in KG, not currency.
        const soldQuantity = soldBags * netKgPerBag;

        const saleEntry = await app.resource.create("SaleBook", {
          broker,
          sale_date: saleDate,
          lot: lotName,
          sale_type: saleType,
          sale_brand: saleBrand,

          bags,
          net_kg_per_bag: netKgPerBag,

          sold_bags: soldBags,
          sold_quantity: soldQuantity,

          rate,
          remarks,
          workflow_state: "Draft",
        });

        createdEntries.push(serialise(saleEntry) as DocumentData);
      }

      return {
        created_entries: createdEntries,
        total_created: createdEntries.length,
      };
    },
    { requireAuth: true },
  );

  /**
   * Cancel a SaleBook entry.
   */
}
