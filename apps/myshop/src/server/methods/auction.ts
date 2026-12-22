import { Document, type MethodRegistry } from "nodra";
import { StockService } from "../services/stock.service";
import { getNodra } from "../nodra-app";

type Data = Record<string, unknown>;

function text(data: Data, key: string): string {
  return String(data[key] ?? "").trim();
}

function numeric(data: Data, key: string): number {
  const result = Number(data[key] ?? 0);
  return Number.isFinite(result) ? result : 0;
}

function dataOf(document: { getData(): Record<string, unknown> }): Data {
  return document.getData();
}

export function registerAuctionMethods(registry: MethodRegistry): void {
  registry.register("auction.get_available_lots", async (ctx) => {
    const factory = String(ctx.args.factory ?? "").trim();
    if (!factory) throw new Error("Factory is required.");

    const app = await getNodra();
    return new StockService(app.orm).getAvailableLotsAtLocation({
      location: { location_type: "Factory", factory },
      limit: 1000,
      offset: 0,
    });
  }, { requireAuth: true });

  registry.register("auction.transfer.dispatch", async (ctx) => {
    const name = String(ctx.args.name ?? "").trim();
    if (!name) throw new Error("Auction Transfer is required.");

    const app = await getNodra();
    const transfer = await app.orm.getDoc("AuctionTransfer", name);
    if (!transfer) throw new Error(`Auction Transfer "${name}" was not found.`);

    const row = dataOf(transfer);
    const state = text(row, "workflow_state");
    if (state === "Dispatched" || state === "Received") {
      return { document: row, already_dispatched: true };
    }
    if (state !== "Draft") throw new Error("Only Draft Auction Transfers can be dispatched.");

    const lot = text(row, "lot");
    const factory = text(row, "source_factory");
    const warehouse = text(row, "warehouse");
    const bags = numeric(row, "bags");
    const quantity = numeric(row, "quantity");
    if (!lot || !factory || !warehouse) throw new Error("Lot, source factory and destination warehouse are required.");
    if (!Number.isSafeInteger(bags) || bags <= 0 || quantity <= 0) throw new Error("Transfer bags and quantity must be positive.");

    const posted = await app.orm.getList("StockLedger", {
      filters: { voucher_type: "AuctionTransfer", voucher_no: name, movement_type: "Transfer Out" },
      limit: 1,
    });
    if (posted.length === 0) {
      await new StockService(app.orm).moveStock({
        lot,
        movement_type: "Transfer Out",
        bags,
        quantity,
        source: { location_type: "Factory", factory },
        destination: { location_type: "Warehouse", warehouse },
        voucher_type: "AuctionTransfer",
        voucher_no: name,
        posting_date: text(row, "dispatch_date") || text(row, "transfer_date"),
        remarks: text(row, "remarks") || "Auction warehouse transfer",
      });
    }

    transfer.set("workflow_state", "Dispatched");
    transfer.set("dispatch_date", text(row, "dispatch_date") || new Date().toISOString().slice(0, 10));
    const updated = await app.orm.update(transfer);
    return { document: dataOf(updated), already_dispatched: posted.length > 0 };
  }, { requireAuth: true });

  registry.register("auction.receipt.create", async (ctx) => {
    const args = (ctx.args ?? {}) as Data;
    const transferName = text(args, "auction_transfer");
    const receivedBags = numeric(args, "received_bags");
    const receivedQuantity = numeric(args, "received_quantity");
    if (!transferName) throw new Error("Auction Transfer is required.");
    if (!Number.isSafeInteger(receivedBags) || receivedBags < 0 || receivedQuantity < 0) {
      throw new Error("Received bags and quantity must be zero or positive.");
    }

    const app = await getNodra();
    const transfer = await app.orm.getDoc("AuctionTransfer", transferName);
    if (!transfer) throw new Error("Auction Transfer was not found.");
    const transferData = dataOf(transfer);
    if (text(transferData, "workflow_state") !== "Dispatched") throw new Error("Only dispatched transfers can be received.");
    if (receivedBags > numeric(transferData, "bags") || receivedQuantity > numeric(transferData, "quantity")) {
      throw new Error("Received quantity cannot exceed the dispatched quantity.");
    }

    const postReceiptShortage = async (receiptData: Data): Promise<void> => {
      const shortageBags = numeric(receiptData, "shortage_bags");
      const shortageQuantity = numeric(receiptData, "shortage_quantity");
      if (shortageBags <= 0 && shortageQuantity <= 0) return;

      const lot = text(transferData, "lot");
      const warehouse = text(transferData, "warehouse");
      const receiptName = text(receiptData, "name");
      if (!lot || !warehouse || !receiptName) throw new Error("Receipt shortage details are incomplete.");

      await app.orm.transaction(async (tx) => {
        const posted = await tx.getList("StockLedger", {
          filters: { voucher_type: "AuctionReceipt", voucher_no: receiptName, movement_type: "Adjustment Out" },
          limit: 1,
        });
        if (posted.length) return;

        const entries = await tx.getList("StockLedger", { filters: { lot }, limit: 10000 });
        const balance = entries.reduce(
          (current, entry) => {
            if (entry.get("location_type") === "Warehouse" && String(entry.get("warehouse") ?? "") === warehouse) {
              current.bags += Number(entry.get("bags") ?? 0);
              current.quantity += Number(entry.get("quantity") ?? 0);
            }
            return current;
          },
          { bags: 0, quantity: 0 },
        );
        if (balance.bags + 0.000001 < shortageBags || balance.quantity + 0.000001 < shortageQuantity) {
          throw new Error("Warehouse stock is insufficient to post the recorded receipt shortage.");
        }

        const entry = new Document(app.registry.get("StockLedger"), {
          posting_date: text(receiptData, "receipt_date") || new Date().toISOString().slice(0, 10),
          lot,
          location_type: "Warehouse",
          factory: "",
          warehouse,
          movement_type: "Adjustment Out",
          bags: -shortageBags,
          quantity: -shortageQuantity,
          voucher_type: "AuctionReceipt",
          voucher_no: receiptName,
          voucher_detail_no: "",
          is_reversal: false,
          against_ledger: "",
          remarks: "Auction receipt shortage adjustment",
        });
        await tx.insert(entry);
      });
    };

    const existing = await app.orm.getList("AuctionReceipt", { filters: { auction_transfer: transferName }, limit: 1 });
    if (existing.length) {
      await postReceiptShortage(dataOf(existing[0]));
      transfer.set("workflow_state", "Received");
      await app.orm.update(transfer);
      return { document: dataOf(existing[0]), already_received: true };
    }

    const receipt = await app.resource.create("AuctionReceipt", {
      receipt_date: text(args, "receipt_date") || new Date().toISOString().slice(0, 10),
      auction_transfer: transferName,
      warehouse: text(transferData, "warehouse"),
      received_bags: receivedBags,
      received_quantity: receivedQuantity,
      shortage_bags: numeric(transferData, "bags") - receivedBags,
      shortage_quantity: Number((numeric(transferData, "quantity") - receivedQuantity).toFixed(3)),
      remarks: text(args, "remarks"),
    });
    await postReceiptShortage(dataOf(receipt));
    transfer.set("workflow_state", "Received");
    await app.orm.update(transfer);
    return { document: dataOf(receipt) };
  }, { requireAuth: true });

  registry.register("auction.catalogue_item.create", async (ctx) => {
    const args = (ctx.args ?? {}) as Data;
    const catalogue = text(args, "catalogue");
    const lot = text(args, "lot");
    const transferName = text(args, "auction_transfer");
    const bags = numeric(args, "bags");
    const quantity = numeric(args, "quantity");
    if (!catalogue || !lot || !transferName || !Number.isSafeInteger(bags) || bags <= 0 || quantity <= 0) {
      throw new Error("Catalogue, Lot, Auction Transfer, bags and quantity are required.");
    }

    const app = await getNodra();
    const catalogueDoc = await app.orm.getDoc("AuctionCatalogue", catalogue);
    if (!catalogueDoc) throw new Error("Auction Catalogue was not found.");
    const transfer = await app.orm.getDoc("AuctionTransfer", transferName);
    if (!transfer) throw new Error("Auction Transfer was not found.");
    const transferData = dataOf(transfer);
    if (text(transferData, "workflow_state") !== "Received") throw new Error("Only received Auction Transfers can be added to a Catalogue.");
    if (text(transferData, "lot") !== lot) throw new Error("Selected Lot does not match the Auction Transfer.");
    const receipt = await app.orm.getList("AuctionReceipt", { filters: { auction_transfer: transferName }, limit: 1 });
    if (!receipt.length) throw new Error("A warehouse receipt is required before cataloguing.");
    const receiptData = dataOf(receipt[0]);
    if (bags > numeric(receiptData, "received_bags") || quantity > numeric(receiptData, "received_quantity")) {
      throw new Error("Catalogue quantity cannot exceed the received quantity.");
    }

    const existing = await app.orm.getList("AuctionCatalogueItem", { filters: { catalogue, lot }, limit: 1 });
    if (existing.length) throw new Error("This Lot is already listed in the selected Catalogue.");

    const document = await app.resource.create("AuctionCatalogueItem", {
      catalogue, lot, auction_transfer: transferName,
      catalogue_lot_no: text(args, "catalogue_lot_no"),
      bags, quantity, reserve_rate: numeric(args, "reserve_rate"),
    });
    return { document: dataOf(document) };
  }, { requireAuth: true });

  registry.register("auction.result.create", async (ctx) => {
    const args = (ctx.args ?? {}) as Data;
    const catalogue = text(args, "catalogue");
    const lot = text(args, "lot");
    const resultStatus = text(args, "result_status");
    const soldBags = numeric(args, "sold_bags");
    const soldQuantity = numeric(args, "sold_quantity");
    const rate = numeric(args, "rate");
    if (!catalogue || !lot || !["Sold", "Unsold"].includes(resultStatus)) throw new Error("Catalogue, Lot and a valid result status are required.");

    const app = await getNodra();
    const catalogueItems = await app.orm.getList("AuctionCatalogueItem", { filters: { catalogue, lot }, limit: 1 });
    if (!catalogueItems.length) throw new Error("The Lot is not part of the selected Auction Catalogue.");
    const catalogueItem = dataOf(catalogueItems[0]);
    const duplicate = await app.orm.getList("AuctionResult", { filters: { catalogue, lot }, limit: 1 });
    if (duplicate.length) throw new Error("An auction result already exists for this Lot in the selected Catalogue.");

    if (resultStatus === "Sold") {
      if (!text(args, "buyer")) throw new Error("Buyer is required for a Sold result.");
      if (!Number.isSafeInteger(soldBags) || soldBags <= 0 || soldBags > numeric(catalogueItem, "bags") ||
          soldQuantity <= 0 || soldQuantity > numeric(catalogueItem, "quantity") || rate <= 0) {
        throw new Error("Sold bags, quantity and rate must be valid and cannot exceed the catalogue quantity.");
      }
    } else if (soldBags !== 0 || soldQuantity !== 0) {
      throw new Error("Unsold results must have zero sold bags and quantity.");
    }

    const document = await app.resource.create("AuctionResult", {
      catalogue, lot, result_status: resultStatus,
      buyer: resultStatus === "Sold" ? text(args, "buyer") : "",
      sold_bags: resultStatus === "Sold" ? soldBags : 0,
      sold_quantity: resultStatus === "Sold" ? soldQuantity : 0,
      rate: resultStatus === "Sold" ? rate : 0,
      remarks: text(args, "remarks"),
    });
    return { document: dataOf(document) };
  }, { requireAuth: true });

  registry.register("auction.allocation.create", async (ctx) => {
    const args = (ctx.args ?? {}) as Data;
    const resultName = text(args, "auction_result");
    const buyer = text(args, "buyer");
    const bags = numeric(args, "allocated_bags");
    const quantity = numeric(args, "allocated_quantity");
    const rate = numeric(args, "rate");
    if (!resultName || !buyer || !Number.isSafeInteger(bags) || bags <= 0 || quantity <= 0 || rate <= 0) {
      throw new Error("Result, Buyer, allocated bags, quantity and rate are required.");
    }

    const app = await getNodra();
    const resultDoc = await app.orm.getDoc("AuctionResult", resultName);
    if (!resultDoc) throw new Error("Auction Result was not found.");
    const result = dataOf(resultDoc);
    if (text(result, "result_status") !== "Sold") throw new Error("Only Sold auction results can be allocated.");

    const allocations = await app.orm.getList("BuyerAllocation", { filters: { auction_result: resultName }, limit: 1000 });
    const allocatedBags = allocations.reduce((sum, item) => sum + Number(item.get("allocated_bags") ?? 0), 0);
    const allocatedQuantity = allocations.reduce((sum, item) => sum + Number(item.get("allocated_quantity") ?? 0), 0);
    if (allocatedBags + bags > numeric(result, "sold_bags") || allocatedQuantity + quantity > numeric(result, "sold_quantity") + 0.000001) {
      throw new Error("Buyer allocations cannot exceed the sold quantity.");
    }

    const document = await app.resource.create("BuyerAllocation", {
      auction_result: resultName, buyer, allocated_bags: bags,
      allocated_quantity: quantity, rate, remarks: text(args, "remarks"),
    });
    return { document: dataOf(document) };
  }, { requireAuth: true });

  registry.register("auction.report.get", async () => {
    const app = await getNodra();
    const [transfers, receipts, results, allocations] = await Promise.all([
      app.orm.getList("AuctionTransfer", { limit: 10000 }),
      app.orm.getList("AuctionReceipt", { limit: 10000 }),
      app.orm.getList("AuctionResult", { limit: 10000 }),
      app.orm.getList("BuyerAllocation", { limit: 10000 }),
    ]);
    const transferData = transfers.map(dataOf);
    const resultData = results.map(dataOf);
    const allocationData = allocations.map(dataOf);
    return {
      transfers: transferData.length,
      dispatched: transferData.filter((row) => ["Dispatched", "Received"].includes(text(row, "workflow_state"))).length,
      receipts: receipts.length,
      sold_lots: resultData.filter((row) => text(row, "result_status") === "Sold").length,
      unsold_lots: resultData.filter((row) => text(row, "result_status") === "Unsold").length,
      sold_bags: resultData.reduce((sum, row) => sum + numeric(row, "sold_bags"), 0),
      sold_quantity: resultData.reduce((sum, row) => sum + numeric(row, "sold_quantity"), 0),
      allocated_bags: allocationData.reduce((sum, row) => sum + numeric(row, "allocated_bags"), 0),
      allocated_quantity: allocationData.reduce((sum, row) => sum + numeric(row, "allocated_quantity"), 0),
    };
  }, { requireAuth: true });
}
