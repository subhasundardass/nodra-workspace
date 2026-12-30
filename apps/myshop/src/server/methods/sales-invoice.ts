/**
 * Nodra methods for the "SalesInvoice" doctype.
 *
 * Fetches confirmed Dispatch records that are pending invoicing.
 * Groups pending records by Buyer + Broker.
 *
 * Billing and Shipping addresses are read from Dispatch snapshots,
 * preserving the addresses saved when each Dispatch was created.
 */

import type { MethodRegistry } from "nodra";
import type { Filters } from "nodra/orm/crud";
import { company } from "@/config/company";
import { getNodra } from "../nodra-app";

import type { Document } from "nodra";
import { SalesInvoice } from "../../../doctypes/sales-invoice/sales-invoice";
import { serialise } from "../http";

type DocumentData = Record<string, unknown>;

function toNumber(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function isCancelled(data: DocumentData): boolean {
  return Number(data.docstatus) === 98 || data.workflow_state === "Cancelled";
}

function isConfirmed(data: DocumentData): boolean {
  return Number(data.docstatus) === 51 || data.workflow_state === "Confirmed";
}

function getText(value: unknown): string {
  return String(value ?? "").trim();
}

async function getInvoiceLotCount(
  app: Awaited<ReturnType<typeof getNodra>>,
  invoiceName: string,
): Promise<number> {
  const invoice = await app.orm.getDoc("SalesInvoice", invoiceName);

  if (!invoice) return 0;

  const items = invoice.get("items");

  if (!Array.isArray(items)) return 0;

  return new Set(items.map((item) => getText(item.lot)).filter(Boolean)).size;
}

function buildMap(records: unknown[]): Map<string, DocumentData> {
  const map = new Map<string, DocumentData>();

  for (const record of records) {
    const data = serialise(record) as DocumentData;
    const name = getText(data.name);

    if (name) {
      map.set(name, data);
    }
  }

  return map;
}

export function registerSalesInvoiceMethods(registry: MethodRegistry): void {
  /**
   * Get pending invoices.
   *
   * Fetches confirmed Dispatch records that are not already
   * included in a Draft or Confirmed SalesInvoice.
   *
   * Groups records by Buyer + Broker.
   */

  registry.register(
    "salesinvoice.get_pending_invoices",
    async (ctx) => {
      const app = await getNodra();

      // --------------------------------------------------
      // Pagination and sorting
      // --------------------------------------------------

      const requestedLimit = Number(ctx.args.limit);
      const requestedOffset = Number(ctx.args.offset);

      const limit = Number.isFinite(requestedLimit)
        ? Math.min(100, Math.max(1, Math.trunc(requestedLimit)))
        : 100;

      const offset = Number.isFinite(requestedOffset)
        ? Math.max(0, Math.trunc(requestedOffset))
        : 0;

      const sortOrder =
        getText(ctx.args.sort_order).toLowerCase() === "desc" ? "desc" : "asc";

      // --------------------------------------------------
      // Load all records in pages.
      // --------------------------------------------------

      const getAllRecords = async (
        doctype: string,
        filters?: Filters,
        orderBy?: string,
      ) => {
        const pageSize = 500;
        const records: Document[] = [];

        let pageOffset = 0;

        while (true) {
          const page = await app.orm.getList(doctype, {
            limit: pageSize,
            offset: pageOffset,
            ...(filters ? { filters } : {}),
            ...(orderBy ? { orderBy } : {}),
          });

          records.push(...page);

          if (page.length < pageSize) break;

          pageOffset += pageSize;
        }

        return records;
      };

      // --------------------------------------------------
      // Load required records.
      // --------------------------------------------------

      const [
        dispatchRecords,
        saleBookRecords,
        invoiceRecords,
        partyRecords,
        brokerRecords,
        lotRecords,
      ] = await Promise.all([
        getAllRecords(
          "Dispatch",
          { docstatus: 51 },
          `dispatch_date ${sortOrder}`,
        ),

        getAllRecords("SaleBook", { docstatus: 51 }),

        getAllRecords("SalesInvoice", {
          docstatus: ["in", [0, 51]],
        }),

        getAllRecords("Party"),
        getAllRecords("Broker"),
        getAllRecords("Lots"),
      ]);

      // --------------------------------------------------
      // Build lookup maps.
      // --------------------------------------------------

      const saleBookMap = buildMap(saleBookRecords);
      const partyMap = buildMap(partyRecords);
      const brokerMap = buildMap(brokerRecords);
      const lotMap = buildMap(lotRecords);

      // --------------------------------------------------
      // Identify Dispatches already reserved by invoices.
      //
      // Draft      -> Reserved
      // Confirmed  -> Reserved
      // Cancelled  -> Released
      // --------------------------------------------------

      const invoicedDispatches = new Set<string>();

      for (const invoiceRecord of invoiceRecords) {
        const invoice = serialise(invoiceRecord) as DocumentData;

        if (isCancelled(invoice)) continue;

        const items = Array.isArray(invoice.items) ? invoice.items : [];

        for (const item of items) {
          if (!item || typeof item !== "object") continue;

          const dispatchName = getText((item as DocumentData).dispatch);

          if (dispatchName) {
            invoicedDispatches.add(dispatchName);
          }
        }
      }

      // --------------------------------------------------
      // Invoice group structure.
      // --------------------------------------------------

      type InvoiceGroup = {
        name: string;

        buyer: string;
        buyer_name: string;

        broker: string;
        broker_name: string;

        stock_location: string;

        buyer_gstin: string;
        billing_address: string;
        shipping_address: string;
        place_of_supply: string;

        address_mismatch: boolean;

        dispatch_count: number;
        total_bags: number;
        total_kgs: number;

        dispatches: DocumentData[];
      };

      const groups = new Map<string, InvoiceGroup>();

      // --------------------------------------------------
      // Process confirmed Dispatches.
      // --------------------------------------------------

      for (const dispatchRecord of dispatchRecords) {
        const dispatch = serialise(dispatchRecord) as DocumentData;

        if (!isConfirmed(dispatch) || isCancelled(dispatch)) {
          continue;
        }

        const dispatchName = getText(dispatch.name);
        const saleBookName = getText(dispatch.sale_book);
        const buyerName = getText(dispatch.party);

        if (!dispatchName || !saleBookName || !buyerName) {
          continue;
        }

        // Already reserved by another invoice.
        if (invoicedDispatches.has(dispatchName)) {
          continue;
        }

        // ------------------------------------------------
        // Validate linked SaleBook.
        // ------------------------------------------------

        const sale = saleBookMap.get(saleBookName);

        if (!sale || !isConfirmed(sale) || isCancelled(sale)) {
          continue;
        }

        const brokerName = getText(sale.broker);

        if (!brokerName) continue;

        // Dispatch broker must agree with SaleBook broker.
        const dispatchBroker = getText(dispatch.broker);

        if (dispatchBroker && dispatchBroker !== brokerName) {
          continue;
        }

        // ------------------------------------------------
        // Resolve linked master records.
        // ------------------------------------------------

        const party = partyMap.get(buyerName);
        const broker = brokerMap.get(brokerName);

        if (!party) continue;

        const lotName = getText(sale.lot);
        const lot = lotMap.get(lotName);

        // SalesInvoiceItem requires a valid Lot.
        if (!lotName || !lot) continue;

        // ------------------------------------------------
        // Resolve stock location.
        // ------------------------------------------------

        const stockLocation = getText(lot.factory);

        // ------------------------------------------------
        // Resolve quantities and rate.
        // ------------------------------------------------

        const bags = toNumber(dispatch.total_bags);
        const kgs = toNumber(dispatch.total_kgs);
        const rate = toNumber(sale.rate);

        if (bags <= 0 || kgs <= 0 || rate < 0) {
          continue;
        }

        const amount = Number((kgs * rate).toFixed(2));

        // ------------------------------------------------
        // Group by Buyer + Broker + Stock Location.
        // ------------------------------------------------

        const groupKey = [buyerName, brokerName, stockLocation].join("::");

        let group = groups.get(groupKey);

        const billingAddress = getText(dispatch.billing_address);
        const shippingAddress = getText(dispatch.shipping_address);

        if (!group) {
          group = {
            name: groupKey,

            buyer: buyerName,
            buyer_name: getText(party.party_name || party.title || buyerName),

            broker: brokerName,
            broker_name: getText(
              broker?.broker_name || broker?.title || brokerName,
            ),

            stock_location: stockLocation,

            buyer_gstin: getText(party.gstin),
            billing_address: billingAddress,
            shipping_address: shippingAddress,
            place_of_supply: getText(party.state),

            address_mismatch: false,

            dispatch_count: 0,
            total_bags: 0,
            total_kgs: 0,

            dispatches: [],
          };

          groups.set(groupKey, group);
        } else {
          // Check address consistency within the group.
          if (
            group.billing_address !== billingAddress ||
            group.shipping_address !== shippingAddress
          ) {
            group.address_mismatch = true;
          }
        }

        // ------------------------------------------------
        // Aggregate group totals.
        // ------------------------------------------------

        group.dispatch_count += 1;
        group.total_bags += bags;
        group.total_kgs += kgs;

        // ------------------------------------------------
        // Add dispatch information.
        // ------------------------------------------------

        group.dispatches.push({
          // Child table references.
          dispatch: dispatchName,
          sale_book: saleBookName,
          lot: lotName,

          // Dispatch information.
          name: dispatchName,
          dispatch_date: dispatch.dispatch_date,
          received_date: dispatch.received_date,

          // Address snapshots.
          billing_address: billingAddress,
          shipping_address: shippingAddress,

          // Lot information.
          lot_no: getText(lot.lot_no),
          stock_location: stockLocation,

          // Sale-time brand from SaleBook.
          mark_brand: getText(sale.sale_brand),

          // Grade.
          grade: getText(sale.grade || lot.grade),

          // Invoice quantities.
          bags,
          kgs,

          // SaleBook selling rate.
          rate,
          amount,

          // Additional dispatch information.
          payment_type: getText(dispatch.payment_type),
          discount_percentage: toNumber(dispatch.discount_percentage),
        });
      }

      // --------------------------------------------------
      // Sort dispatches and normalize totals.
      // --------------------------------------------------

      for (const group of groups.values()) {
        group.dispatches.sort((a, b) => {
          const dateComparison = String(a.dispatch_date ?? "").localeCompare(
            String(b.dispatch_date ?? ""),
          );

          return (
            dateComparison ||
            String(a.dispatch ?? "").localeCompare(String(b.dispatch ?? ""))
          );
        });

        group.total_kgs = Number(group.total_kgs.toFixed(3));
      }

      // --------------------------------------------------
      // Sort invoice groups.
      // --------------------------------------------------

      const documents = Array.from(groups.values()).sort((a, b) => {
        const buyerComparison = a.buyer_name.localeCompare(b.buyer_name);

        const brokerComparison = a.broker_name.localeCompare(b.broker_name);

        const locationComparison = a.stock_location.localeCompare(
          b.stock_location,
        );

        const comparison =
          buyerComparison || brokerComparison || locationComparison;

        return sortOrder === "asc" ? comparison : -comparison;
      });

      // --------------------------------------------------
      // Group-level pagination.
      // --------------------------------------------------

      const totalCount = documents.length;

      const paginatedDocuments = documents.slice(offset, offset + limit);

      // --------------------------------------------------
      // Response.
      // --------------------------------------------------

      return {
        documents: paginatedDocuments,
        limit,
        offset,
        total_count: totalCount,

        total_dispatch_count: documents.reduce(
          (total, group) => total + group.dispatch_count,
          0,
        ),
      };
    },
    { requireAuth: true },
  );
  /**
   * Get invoice preview.
   *
   * Returns eligible Dispatch records for the selected Buyer + Broker.
   * Billing and Shipping addresses come from the Dispatch snapshots.
   */

  registry.register(
    "salesinvoice.get_invoice_preview",
    async (ctx) => {
      const app = await getNodra();

      const buyer = getText(ctx.args.buyer);
      const broker = getText(ctx.args.broker);
      const factory = getText(ctx.args.factory);
      const invoiceName = getText(ctx.args.invoice_name);

      if (!buyer || !broker || !factory) {
        throw new Error("Buyer, Broker and Factory are required.");
      }

      // --------------------------------------------------
      // Load required records.
      // --------------------------------------------------

      const [
        dispatchRecords,
        saleBookRecords,
        lotRecords,
        invoiceRecords,
        partyRecords,
        brokerRecords,
        factoryRecords,
        stockLedgerRecords,
        transporterRecords,
      ] = await Promise.all([
        app.orm.getList("Dispatch", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("SaleBook", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("Lots", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("SalesInvoice", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("Party", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("Broker", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("Factory", {
          limit: 1000,
          offset: 0,
        }),

        app.orm.getList("StockLedger", {
          limit: 10000,
          offset: 0,
        }),

        app.orm.getList("Transporter", {
          limit: 1000,
          offset: 0,
        }),
      ]);

      // --------------------------------------------------
      // Build lookup maps.
      // --------------------------------------------------

      const saleBooks = buildMap(saleBookRecords);
      const lots = buildMap(lotRecords);
      const parties = buildMap(partyRecords);
      const brokers = buildMap(brokerRecords);
      const factories = buildMap(factoryRecords);
      const transporters = buildMap(transporterRecords);

      const stockLedger = stockLedgerRecords.map(
        (record) => serialise(record) as DocumentData,
      );

      // --------------------------------------------------
      // Resolve Buyer and Broker.
      // --------------------------------------------------

      const buyerRecord = parties.get(buyer);
      const brokerRecord = brokers.get(broker);

      if (!buyerRecord) {
        throw new Error(`Buyer ${buyer} not found.`);
      }

      if (!brokerRecord) {
        throw new Error(`Broker ${broker} not found.`);
      }

      const buyerName = getText(
        buyerRecord.party_name ||
          buyerRecord.title ||
          buyerRecord.name ||
          buyer,
      );

      const brokerName = getText(
        brokerRecord.broker_name ||
          brokerRecord.title ||
          brokerRecord.name ||
          broker,
      );

      // --------------------------------------------------
      // Resolve Buyer State.
      // --------------------------------------------------

      const stateName = getText(buyerRecord.state);

      const stateRecord = stateName
        ? await app.orm.getDoc("State", stateName)
        : null;

      const stateData = stateRecord
        ? (serialise(stateRecord) as DocumentData)
        : {};

      const stateTitle = getText(stateData.state_name) || stateName;

      const storedGstCode = getText(stateData.gst_state_code);

      const buyerStateCode = /^\d{2}$/.test(stateName)
        ? stateName
        : storedGstCode;

      // --------------------------------------------------
      // Find Dispatches Already Reserved by Invoices.
      //
      // Draft and Confirmed invoices reserve Dispatches.
      // Cancelled invoices release their Dispatches.
      // --------------------------------------------------

      const reservedDispatches = new Set<string>();

      for (const invoiceRecord of invoiceRecords) {
        const invoice = serialise(invoiceRecord) as DocumentData;

        // Ignore the invoice currently being edited.
        if (invoiceName && getText(invoice.name) === invoiceName) {
          continue;
        }

        // Cancelled invoices do not reserve dispatches.
        if (isCancelled(invoice)) continue;

        const items = Array.isArray(invoice.items) ? invoice.items : [];

        for (const item of items) {
          if (!item || typeof item !== "object") continue;

          const dispatchName = getText((item as DocumentData).dispatch);

          if (dispatchName) {
            reservedDispatches.add(dispatchName);
          }
        }
      }

      // --------------------------------------------------
      // Resolve actual Dispatch Stock Location.
      //
      // Use the StockLedger Dispatch movement.
      // Do not assume Lots.factory is the current location.
      // --------------------------------------------------

      function getDispatchLocation(dispatchName: string, lotName: string) {
        const ledgerEntry = stockLedger.find((entry) => {
          return (
            getText(entry.voucher_type) === "Dispatch" &&
            getText(entry.voucher_no) === dispatchName &&
            getText(entry.lot) === lotName &&
            getText(entry.movement_type) === "Dispatch" &&
            (toNumber(entry.bags) < 0 || toNumber(entry.quantity) < 0)
          );
        });

        if (!ledgerEntry) {
          return {
            location_type: "",
            factory: "",
            factory_name: "",
            factory_location: "",
          };
        }

        const locationType = getText(ledgerEntry.location_type);
        const factoryName = getText(ledgerEntry.factory);

        const factory =
          locationType === "Factory" ? factories.get(factoryName) : undefined;

        return {
          location_type: locationType,

          factory: locationType === "Factory" ? factoryName : "",

          factory_name: getText(
            factory?.factory_name || factory?.title || factory?.name,
          ),

          factory_location: getText(factory?.location),
        };
      }

      // --------------------------------------------------
      // Find Eligible Dispatches for Buyer + Broker.
      // --------------------------------------------------

      const documents = dispatchRecords
        .map((record) => serialise(record) as DocumentData)
        .filter((dispatch) => {
          if (!isConfirmed(dispatch) || isCancelled(dispatch)) {
            return false;
          }

          const dispatchName = getText(dispatch.name);

          if (!dispatchName || reservedDispatches.has(dispatchName)) {
            return false;
          }

          // Buyer must match Dispatch Party.
          if (getText(dispatch.party) !== buyer) {
            return false;
          }

          const saleBook = saleBooks.get(getText(dispatch.sale_book));

          if (!saleBook || !isConfirmed(saleBook) || isCancelled(saleBook)) {
            return false;
          }

          // Broker and Factory are linked through the SaleBook/Lot.
          if (getText(saleBook.broker) !== broker) return false;

          const lot = lots.get(getText(saleBook.lot));
          const saleFactoryName = getText(saleBook.factory || lot?.factory);

          return !factory || saleFactoryName === factory;
        })
        .map((dispatch) => {
          const saleBook = saleBooks.get(getText(dispatch.sale_book))!;

          const lotName = getText(saleBook.lot);
          const lot = lots.get(lotName);

          const bags = toNumber(dispatch.total_bags);
          const kgs = toNumber(dispatch.total_kgs);
          const rate = toNumber(saleBook.rate);

          // Invoice factory belongs to the SaleBook/Lot, not the
          // Dispatch stock movement. A Dispatch may be fulfilled from a
          // different stock location, but the Sale was made for this factory.
          const saleFactoryName = getText(saleBook.factory || lot?.factory);
          const saleFactory = saleFactoryName
            ? factories.get(saleFactoryName)
            : undefined;

          // Keep the stock-ledger location type for dispatch information.
          const location = getDispatchLocation(getText(dispatch.name), lotName);

          return {
            // Dispatch identity.
            name: getText(dispatch.name),
            dispatch: getText(dispatch.name),
            dispatch_date: getText(dispatch.dispatch_date),

            // Address snapshots from Dispatch.
            billing_address: getText(dispatch.billing_address),
            shipping_address: getText(dispatch.shipping_address),

            // Linked documents.
            sale_book: getText(saleBook.name),
            lot: lotName,
            lot_no: getText(lot?.lot_no) || lotName,

            // Lot details.
            mark_brand: getText(saleBook.sale_brand),
            grade: getText(saleBook.grade || lot?.grade),

            // Dispatch quantities.
            bags,
            kgs,

            // Final agreed SaleBook rate.
            rate,
            amount: kgs * rate,

            // Transporter linked to Dispatch.
            transporter: getText(dispatch.transporter),
            transporter_name: getText(
              transporters.get(getText(dispatch.transporter))?.title ||
                transporters.get(getText(dispatch.transporter))?.name,
            ),

            // Factory associated with the SaleBook.
            location_type: location.location_type,
            factory: saleFactoryName,
            factory_name: getText(
              saleFactory?.factory_name || saleFactory?.title || saleFactory?.name || saleFactoryName,
            ),
            factory_location: getText(saleFactory?.location),
          };
        });

      // --------------------------------------------------
      // Buyer Address and Details.
      //
      // Use the first eligible Dispatch as invoice address.
      // --------------------------------------------------

      const firstDispatch = documents[0];

      const billingAddress = getText(firstDispatch?.billing_address);

      const shippingAddress = getText(firstDispatch?.shipping_address);

      const buyerDetails = {
        name: buyer,
        title: buyerName,

        gstin: getText(buyerRecord.gstin),
        pan: getText(buyerRecord.pan),

        address: billingAddress,

        billing_address: billingAddress,
        shipping_address: shippingAddress,

        state: stateName,
        state_name: stateTitle,
        state_code: buyerStateCode,

        city: getText(buyerRecord.city),
        pincode: getText(buyerRecord.pincode),
        country: getText(buyerRecord.country) || "India",

        phone: getText(buyerRecord.phone),
        email: getText(buyerRecord.email),
        credit_days: Math.max(0, Math.trunc(toNumber(buyerRecord.credit_days))),
      };

      // --------------------------------------------------
      // Seller / Company GST Details.
      // --------------------------------------------------

      const sellerDetails = {
        name: company.name,
        gstin: company.gstin,

        address: [company.address1, company.address2]
          .filter(Boolean)
          .join(", "),

        state: company.state,
        state_code: getText(company.state_code),
        phone: company.phone,
        email: company.email,
        website: company.website,
      };

      // --------------------------------------------------
      // Place of Supply and GST Type.
      // --------------------------------------------------

      const placeOfSupply = stateName;
      const placeOfSupplyName = stateTitle;
      const placeOfSupplyCode = buyerStateCode;

      const sellerStateCode = getText(company.state_code);

      let isIntraState: boolean | null = null;
      let gstType = "";

      if (sellerStateCode && placeOfSupplyCode) {
        isIntraState = sellerStateCode === placeOfSupplyCode;

        gstType = isIntraState ? "Intra-State" : "Inter-State";
      }

      // --------------------------------------------------
      // Return Invoice Preview.
      // --------------------------------------------------

      return {
        buyer,
        broker,

        buyer_name: buyerName,
        broker_name: brokerName,

        buyer_details: buyerDetails,
        seller_details: sellerDetails,

        // GST information.
        place_of_supply: placeOfSupply,
        place_of_supply_name: placeOfSupplyName,
        place_of_supply_code: placeOfSupplyCode,

        seller_state_code: sellerStateCode,

        is_intra_state: isIntraState,
        gst_type: gstType,
        gst_rate: 5,

        // Dispatch records.
        dispatches: documents,
        total_count: documents.length,
      };
    },
    { requireAuth: true },
  );

  /**
   * Create Sales Invoice.
   *
   * Creates a new SalesInvoice document with the provided details.
   * Validates that at least one dispatch is selected for invoicing.
   * Returns the name of the newly created SalesInvoice document.
   */
  /**
   * Create Sales Invoice.
   *
   * Creates a Draft SalesInvoice and reserves its Dispatches.
   * All quantities, rates, amounts and GST are recalculated
   * from the linked Dispatch and SaleBook records.
   */

  registry.register(
    "salesinvoice.create",
    async (ctx) => {
      const app = await getNodra();

      // --------------------------------------------------
      // Read and validate request data.
      // --------------------------------------------------

      const rawData: unknown = ctx.args.data;

      if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
        throw new Error("Invalid Sales Invoice data.");
      }

      const data = rawData as DocumentData;

      const buyer = getText(data.buyer);
      const broker = getText(data.broker);
      const factory = getText(ctx.args.factory);
      const invoiceDate = getText(data.invoice_date);

      const billingAddress = getText(data.billing_address);
      const shippingAddress = getText(data.shipping_address);
      const remarks = getText(data.remarks);

      const selectedItems = Array.isArray(data.items) ? data.items : [];

      if (!buyer || !broker) {
        throw new Error("Buyer and Broker are required.");
      }

      if (!invoiceDate) {
        throw new Error("Invoice Date is required.");
      }

      if (selectedItems.length === 0) {
        throw new Error("Please select at least one Dispatch.");
      }

      // --------------------------------------------------
      // Get selected Dispatch names.
      // --------------------------------------------------

      const dispatchNames = selectedItems.map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
          throw new Error("Invalid invoice item.");
        }

        return getText((item as DocumentData).dispatch);
      });

      if (dispatchNames.some((name) => !name)) {
        throw new Error("Every invoice item must have a Dispatch.");
      }

      if (new Set(dispatchNames).size !== dispatchNames.length) {
        throw new Error("Duplicate Dispatches are not allowed.");
      }

      // --------------------------------------------------
      // Load records.
      // --------------------------------------------------

      const [
        dispatchRecords,
        saleBookRecords,
        lotRecords,
        invoiceRecords,
        partyRecords,
        brokerRecords,
      ] = await Promise.all([
        app.orm.getList("Dispatch", {
          limit: 10000,
          offset: 0,
        }),

        app.orm.getList("SaleBook", {
          limit: 10000,
          offset: 0,
        }),

        app.orm.getList("Lots", {
          limit: 10000,
          offset: 0,
        }),

        app.orm.getList("SalesInvoice", {
          limit: 10000,
          offset: 0,
        }),

        app.orm.getList("Party", {
          limit: 10000,
          offset: 0,
        }),

        app.orm.getList("Broker", {
          limit: 10000,
          offset: 0,
        }),
      ]);

      const dispatches = buildMap(dispatchRecords);
      const saleBooks = buildMap(saleBookRecords);
      const lots = buildMap(lotRecords);
      const parties = buildMap(partyRecords);
      const brokers = buildMap(brokerRecords);

      // --------------------------------------------------
      // Validate Buyer and Broker.
      // --------------------------------------------------

      const party = parties.get(buyer);
      const brokerRecord = brokers.get(broker);

      if (!party) {
        throw new Error(`Buyer ${buyer} not found.`);
      }

      if (!brokerRecord) {
        throw new Error(`Broker ${broker} not found.`);
      }

      // --------------------------------------------------
      // Check Dispatch reservation.
      // Draft and Confirmed invoices reserve Dispatches.
      // Cancelled invoices release them.
      // --------------------------------------------------

      const reservedDispatches = new Set<string>();

      for (const invoiceRecord of invoiceRecords) {
        const invoice = serialise(invoiceRecord) as DocumentData;

        if (isCancelled(invoice)) continue;

        const items = Array.isArray(invoice.items) ? invoice.items : [];

        for (const item of items) {
          if (!item || typeof item !== "object") continue;

          const dispatchName = getText((item as DocumentData).dispatch);

          if (dispatchName) {
            reservedDispatches.add(dispatchName);
          }
        }
      }

      // --------------------------------------------------
      // Resolve GST type.
      // --------------------------------------------------

      const stateName = getText(party.state);

      if (!stateName) {
        throw new Error("Buyer State is required for GST calculation.");
      }

      const stateRecord = await app.orm.getDoc("State", stateName);

      if (!stateRecord) {
        throw new Error(`State ${stateName} not found.`);
      }

      const stateData = serialise(stateRecord) as DocumentData;

      const buyerStateCode = /^\d{2}$/.test(stateName)
        ? stateName
        : getText(stateData.gst_state_code);

      const sellerStateCode = getText(company.state_code);

      if (!buyerStateCode || !sellerStateCode) {
        throw new Error("Buyer or Seller GST State Code is missing.");
      }

      const gstType =
        buyerStateCode === sellerStateCode ? "Intra-State" : "Inter-State";

      const gstRate = 5;

      // --------------------------------------------------
      // Build invoice items from actual records.
      // --------------------------------------------------

      const invoiceItems: DocumentData[] = [];

      let totalBags = 0;
      let totalKgs = 0;
      let subtotal = 0;

      for (const dispatchName of dispatchNames) {
        const dispatch = dispatches.get(dispatchName);

        if (!dispatch) {
          throw new Error(`Dispatch ${dispatchName} not found.`);
        }

        if (!isConfirmed(dispatch) || isCancelled(dispatch)) {
          throw new Error(`Dispatch ${dispatchName} is not confirmed.`);
        }

        if (reservedDispatches.has(dispatchName)) {
          throw new Error(
            `Dispatch ${dispatchName} is already included in another invoice.`,
          );
        }

        if (getText(dispatch.party) !== buyer) {
          throw new Error(
            `Dispatch ${dispatchName} does not belong to the selected Buyer.`,
          );
        }

        // Resolve SaleBook.
        const saleBookName = getText(dispatch.sale_book);
        const saleBook = saleBooks.get(saleBookName);

        if (!saleBook || !isConfirmed(saleBook) || isCancelled(saleBook)) {
          throw new Error(
            `Confirmed SaleBook not found for Dispatch ${dispatchName}.`,
          );
        }

        if (getText(saleBook.broker) !== broker) {
          throw new Error(
            `Dispatch ${dispatchName} does not belong to the selected Broker.`,
          );
        }

        // Resolve Lot and verify the invoice stays within one factory.
        const lotName = getText(saleBook.lot);
        const lot = lots.get(lotName);

        if (!lotName || !lot) {
          throw new Error(`Lot not found for Dispatch ${dispatchName}.`);
        }

        const saleFactoryName = getText(saleBook.factory || lot.factory);
        if (saleFactoryName !== factory) {
          throw new Error(
            `Dispatch ${dispatchName} does not belong to the selected Factory.`,
          );
        }

        // Actual quantities and rate.
        const bags = toNumber(dispatch.total_bags);
        const kgs = toNumber(dispatch.total_kgs);
        const rate = toNumber(saleBook.rate);

        if (bags <= 0 || kgs <= 0 || rate < 0) {
          throw new Error(
            `Invalid quantity or rate in Dispatch ${dispatchName}.`,
          );
        }

        const amount = Number((kgs * rate).toFixed(2));

        totalBags += bags;
        totalKgs += kgs;
        subtotal += amount;

        invoiceItems.push({
          dispatch: dispatchName,
          sale_book: saleBookName,
          lot: lotName,

          // Brand and grade at the time of sale.
          mark_brand: getText(saleBook.sale_brand),
          grade: getText(saleBook.grade || lot.grade),

          bags,
          kgs: Number(kgs.toFixed(3)),
          rate,
          amount,
        });
      }

      // --------------------------------------------------
      // Validate address snapshots.
      // --------------------------------------------------

      const firstDispatchName = dispatchNames[0];

      if (!firstDispatchName) {
        throw new Error("No Dispatch selected.");
      }

      const firstDispatch = dispatches.get(firstDispatchName);

      if (!firstDispatch) {
        throw new Error(`Dispatch ${firstDispatchName} not found.`);
      }

      const expectedBillingAddress = getText(firstDispatch.billing_address);

      const expectedShippingAddress = getText(firstDispatch.shipping_address);

      for (const dispatchName of dispatchNames) {
        const dispatch = dispatches.get(dispatchName);

        if (!dispatch) {
          throw new Error(`Dispatch ${dispatchName} not found.`);
        }

        if (
          getText(dispatch.billing_address) !== expectedBillingAddress ||
          getText(dispatch.shipping_address) !== expectedShippingAddress
        ) {
          throw new Error(
            "Selected Dispatches have different billing or shipping addresses. Please create separate invoices.",
          );
        }
      }

      const finalBillingAddress = billingAddress || expectedBillingAddress;

      const finalShippingAddress = shippingAddress || expectedShippingAddress;

      if (!finalBillingAddress || !finalShippingAddress) {
        throw new Error("Billing Address and Shipping Address are required.");
      }

      // --------------------------------------------------
      // Calculate GST.
      // --------------------------------------------------

      subtotal = Number(subtotal.toFixed(2));

      let cgstRate = 0;
      let sgstRate = 0;
      let igstRate = 0;

      let cgstAmount = 0;
      let sgstAmount = 0;
      let igstAmount = 0;

      if (gstType === "Intra-State") {
        cgstRate = gstRate / 2;
        sgstRate = gstRate / 2;

        cgstAmount = Number(((subtotal * cgstRate) / 100).toFixed(2));

        sgstAmount = Number(((subtotal * sgstRate) / 100).toFixed(2));
      } else {
        igstRate = gstRate;

        igstAmount = Number(((subtotal * igstRate) / 100).toFixed(2));
      }

      const totalTax = Number(
        (cgstAmount + sgstAmount + igstAmount).toFixed(2),
      );

      const grandTotal = Number((subtotal + totalTax).toFixed(2));

      // Buyer credit terms provide the default due date. A supplied
      // due_date takes precedence as an invoice-level override.
      const requestedDueDate = getText(data.due_date);
      const hasCreditTerms = party.credit_days !== undefined && party.credit_days !== null && party.credit_days !== "";
      const creditDays = Math.max(0, Math.trunc(toNumber(party.credit_days)));
      const calculatedDueDate = hasCreditTerms ? (() => {
        const date = new Date(`${invoiceDate}T00:00:00.000Z`);
        if (!Number.isFinite(date.getTime())) {
          throw new Error("Invoice Date is invalid.");
        }
        date.setUTCDate(date.getUTCDate() + creditDays);
        return date.toISOString().slice(0, 10);
      })() : "";
      const dueDateValue = requestedDueDate || calculatedDueDate;
      if (dueDateValue) {
        const parsedDueDate = new Date(`${dueDateValue}T00:00:00.000Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDateValue) ||
            !Number.isFinite(parsedDueDate.getTime()) ||
            parsedDueDate.toISOString().slice(0, 10) !== dueDateValue) {
          throw new Error("A valid Due Date is required.");
        }
        if (dueDateValue < invoiceDate) {
          throw new Error("Due Date cannot be before Invoice Date.");
        }
      }

      // --------------------------------------------------
      // Create SalesInvoice Draft.
      // --------------------------------------------------

      const invoiceData: DocumentData = {
        buyer,
        broker,
        invoice_date: invoiceDate,
        due_date: dueDateValue || null,

        billing_address: finalBillingAddress,
        shipping_address: finalShippingAddress,

        buyer_gstin: getText(party.gstin),
        buyer_pan: getText(party.pan),
        place_of_supply: stateName,

        gst_type: gstType,
        gst_rate: gstRate,

        items: invoiceItems,

        total_bags: totalBags,
        total_kgs: Number(totalKgs.toFixed(3)),

        subtotal,

        cgst_rate: cgstRate,
        sgst_rate: sgstRate,
        igst_rate: igstRate,

        cgst_amount: cgstAmount,
        sgst_amount: sgstAmount,
        igst_amount: igstAmount,

        total_tax: totalTax,
        grand_total: grandTotal,

        remarks,

        workflow_state: "Draft",
        docstatus: 0,
      };

      const meta = app.registry.get("SalesInvoice");

      if (!meta) {
        throw new Error("SalesInvoice DocType is not registered.");
      }

      const doc = new SalesInvoice(meta, invoiceData);

      const inserted = await app.orm.insert(doc);

      return serialise(inserted);
    },
    { requireAuth: true },
  );

  /**
   * Get Sale Invoice list
   */

  /**
   * Get Sales Invoice list.
   *
   * Returns saved SalesInvoice documents with pagination.
   */
  registry.register(
    "salesinvoice.get_list",
    async (ctx) => {
      const app = await getNodra();

      const requestedLimit = Number(ctx.args.limit);
      const requestedOffset = Number(ctx.args.offset);

      const limit = Number.isFinite(requestedLimit)
        ? Math.min(1000, Math.max(1, Math.trunc(requestedLimit)))
        : 100;

      const offset = Number.isFinite(requestedOffset)
        ? Math.max(0, Math.trunc(requestedOffset))
        : 0;

      const sortOrder =
        getText(ctx.args.sort_order).toLowerCase() === "asc" ? "asc" : "desc";

      const records = await app.orm.getAll("SalesInvoice", {
        limit,
        offset,
        orderBy: `invoice_date ${sortOrder}`,
        withRelations: {
          buyer_details: {
            doctype: "Party",
            linkField: "buyer",
            type: "one",
            direction: "forward",
            fields: ["name", "title"],
          },
          broker_details: {
            doctype: "Broker",
            linkField: "broker",
            type: "one",
            direction: "forward",
            fields: ["name", "title"],
          },
        },
      });

      const documents = records.map(
        (record) => serialise(record) as DocumentData,
      );

      return {
        documents,
        limit,
        offset,
        total_count: documents.length,
      };
    },
    { requireAuth: true },
  );

  /**
   * Sales Invoice Report.
   *
   * Returns saved SalesInvoice records with pagination,
   * filtering and calculated numeric totals.
   */
  registry.register(
    "salesinvoice.report.index",
    async (ctx) => {
      const app = await getNodra();
      const args = ctx.args ?? {};

      const requestedLimit = Number(args.limit);
      const requestedOffset = Number(args.offset);

      const limit = Number.isFinite(requestedLimit)
        ? Math.min(1000, Math.max(1, Math.trunc(requestedLimit)))
        : 100;

      const offset = Number.isFinite(requestedOffset)
        ? Math.max(0, Math.trunc(requestedOffset))
        : 0;

      const sortOrder =
        getText(args.sort_order).toLowerCase() === "asc" ? "asc" : "desc";

      // This report displays confirmed invoices only.
      const filters: Filters = {
        workflow_state: "Confirmed",
      };

      if (args.buyer) {
        filters.buyer = getText(args.buyer);
      }

      if (args.broker) {
        filters.broker = getText(args.broker);
      }

      if (args.from_date) {
        filters.invoice_date = [">=", getText(args.from_date)];
      }

      if (args.to_date) {
        filters.invoice_date = ["<=", getText(args.to_date)];
      }

      const records = await app.orm.getList("SalesInvoice", {
        limit,
        offset,
        orderBy: `invoice_date ${sortOrder}`,
        filters,
      });

      const totalCount = await app.orm.getCount("SalesInvoice", filters);

      // Load Party and Broker records for title resolution.
      const getAllRecords = async (doctype: string) => {
        const pageSize = 500;
        const allRecords: Document[] = [];
        let pageOffset = 0;

        while (true) {
          const page = await app.orm.getList(doctype, {
            limit: pageSize,
            offset: pageOffset,
          });

          allRecords.push(...page);

          if (page.length < pageSize) break;

          pageOffset += pageSize;
        }

        return allRecords;
      };

      const [partyRecords, brokerRecords] = await Promise.all([
        getAllRecords("Party"),
        getAllRecords("Broker"),
      ]);

      const partyMap = buildMap(partyRecords);
      const brokerMap = buildMap(brokerRecords);

      // Count distinct lots in an invoice.
      const getInvoiceLotCount = async (
        invoiceName: string,
      ): Promise<number> => {
        const invoice = await app.orm.getDoc("SalesInvoice", invoiceName);

        if (!invoice) return 0;

        const items = invoice.get("items");

        if (!Array.isArray(items)) return 0;

        const lots = items.map((item) => getText(item.lot)).filter(Boolean);

        return new Set(lots).size;
      };

      const documents = await Promise.all(
        records.map(async (record) => {
          const invoice = serialise(record) as DocumentData;

          const buyerId = getText(invoice.buyer);
          const brokerId = getText(invoice.broker);

          const party = partyMap.get(buyerId);
          const broker = brokerMap.get(brokerId);

          const noOfLots = await getInvoiceLotCount(getText(invoice.name));

          return {
            ...invoice,

            buyer_title: getText(party?.title || buyerId),
            broker_title: getText(broker?.title || brokerId),

            no_of_lots: noOfLots,

            total_bags: toNumber(invoice.total_bags),
            total_kgs: toNumber(invoice.total_kgs),

            taxable_amount: toNumber(invoice.subtotal),

            cgst_amount: toNumber(invoice.cgst_amount),
            sgst_amount: toNumber(invoice.sgst_amount),
            igst_amount: toNumber(invoice.igst_amount),

            total_tax: toNumber(invoice.total_tax),
            grand_total: toNumber(invoice.grand_total),
          };
        }),
      );

      return {
        documents,
        total_count: totalCount,
        limit,
        offset,
      };
    },
    { requireAuth: true },
  );
}
