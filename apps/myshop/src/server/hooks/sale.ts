import { WorkflowActionHooks } from "nodra/orm/workflow-hooks";
import { StockService } from "../services/stock.service";

export const saleBookHooks: WorkflowActionHooks = {
  "SaleBook.Confirm": async ({ orm, doc }) => {
    const saleBook = doc.name;

    const stockService = new StockService(orm);

    // Prevent duplicate dispatch entries.
    const existingDispatch = await orm.getList("StockLedger", {
      filters: {
        voucher_type: "SaleBook",
        voucher_no: saleBook,
        voucher_detail_no: "",
        movement_type: "Dispatch",
      },
      limit: 1,
    });

    if (existingDispatch.length > 0) {
      return;
    }

    const lot = String(doc.get("lot") ?? "").trim();
    const bags = Number(doc.get("sold_bags") ?? 0);
    const quantity = Number(doc.get("sold_quantity") ?? 0);

    if (!lot) {
      throw new Error("Lot is required for SaleBook confirmation.");
    }

    if (bags <= 0 || quantity <= 0) {
      throw new Error("Sold bags and quantity must be greater than zero.");
    }

    // Get lot's stock location.
    const lots = await orm.getList("Lots", {
      filters: {
        name: lot,
      },
      limit: 1,
    });

    const lotDoc = lots[0];

    if (!lotDoc) {
      throw new Error(`Lot ${lot} not found.`);
    }

    const factory = String(lotDoc.get("factory") ?? "").trim();
    const warehouse = String(lotDoc.get("warehouse") ?? "").trim();

    let source;

    if (factory && !warehouse) {
      source = {
        location_type: "Factory" as const,
        factory,
      };
    } else if (warehouse && !factory) {
      source = {
        location_type: "Warehouse" as const,
        warehouse,
      };
    } else {
      throw new Error(`Lot ${lot} must have exactly one stock location.`);
    }

    // Create outgoing stock movement.
    await stockService.moveStock({
      lot,
      movement_type: "Sale",
      bags: -bags,
      quantity: -quantity,
      source,
      voucher_type: "SaleBook",
      voucher_no: saleBook,
      posting_date: String(doc.get("sale_date") ?? ""),
      remarks: `Stock deducted against confirmed SaleBook ${saleBook}.`,
    });
  },
};
