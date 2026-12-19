import * as React from "react";

import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// import { callMethod } from "@/lib/call-method";
import { DateField } from "@/components/doctype/fields/date-field";
import { LinkField } from "@/components/doctype/fields/link-field";

import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { callMethod } from "@/lib/call-method";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------
type DocumentRecord = Record<string, unknown>;

interface BatchSaleFormProps {
  form: NodraForm;
  availableLots: DocumentRecord[];
}

type SaleType = "Bid" | "Advance";

interface AvailableLot {
  name: string;
  lot_no: string;
  factory: string;
  original_brand: string;
  bags: number;
  net_kg_per_bag: number;
  total_kgs: number;
  sale_type?: SaleType;
}

interface SaleItem {
  lot: string;
  sale_type: SaleType;
  sale_brand: string;
  sold_bags: number;
  sale_rate: number;
  net_kg_per_bag: number;
}

interface SaleItemsField {
  state: {
    value: SaleItem[];
  };
  handleChange: (value: SaleItem[]) => void;
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function FieldRow({
  label,
  children,
  required = false,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
      <label className="text-sm font-medium">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </label>

      <div className="min-w-0">{children}</div>
    </div>
  );
}

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border bg-card p-4 md:p-5">
      <div>
        <h3 className="font-semibold">{title}</h3>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>

      {children}
    </section>
  );
}

// -----------------------------------------------------------------------------
// Lot Selection
// -----------------------------------------------------------------------------

function LotSelectionPanel({
  form,
  factory,
  availableLots,
  brand,
}: {
  form: NodraForm;
  factory: string;
  brand: string;
  availableLots: DocumentRecord[];
}) {
  // const [lots, setLots] = React.useState<AvailableLot[]>([]);
  const [search, setSearch] = React.useState("");
  // const [loading, setLoading] = React.useState(false);
  // const [error, setError] = React.useState("");
  const [factoryBrands, setFactoryBrands] = React.useState<string[]>([]);
  const [bulkRate, setBulkRate] = React.useState("");
  const [setAll, setSetAll] = React.useState(false);

  const previousFactory = React.useRef(factory);

  // Clear selected lots only when Factory changes.
  React.useEffect(() => {
    if (previousFactory.current !== factory) {
      form.setFieldValue("batch_sale_items", []);
      previousFactory.current = factory;
    }
  }, [factory, form]);

  // Load available lots when Factory or Brand changes.
  // React.useEffect(() => {
  //   let active = true;

  // async function loadLots() {
  //   setLots([]);
  //   setSearch("");
  //   setError("");

  //   if (!factory && !brand) {
  //     setLoading(false);
  //     return;
  //   }

  //   setLoading(true);

  //   try {
  //     const result = await callMethod<{
  //       documents: AvailableLot[];
  //       total_count: number;
  //     }>("stock.get_available_lots", {
  //       factory: factory || undefined,
  //       brand: brand || undefined,
  //     });

  //     if (active) {
  //       setLots(result.documents ?? []);
  //     }
  //   } catch (error) {
  //     console.error("Failed to load available lots:", error);

  //     if (active) {
  //       setError(
  //         error instanceof Error
  //           ? error.message
  //           : "Unable to load available lots.",
  //       );
  //     }
  //   } finally {
  //     if (active) {
  //       setLoading(false);
  //     }
  //   }
  // }

  // void loadLots();

  //   return () => {
  //     active = false;
  //   };
  // }, [factory, brand]);

  // const factoryBrands = React.useMemo(() => {
  //   return [
  //     ...new Set(
  //       availableLots
  //         .filter(
  //           (lot) =>
  //             String(lot.factory ?? "") === factory &&
  //             String(lot.original_brand ?? "").trim(),
  //         )
  //         .map((lot) => String(lot.original_brand).trim()),
  //     ),
  //   ].sort();
  // }, [availableLots, factory]);

  React.useEffect(() => {
    let active = true;

    async function loadFactoryBrands() {
      setFactoryBrands([]);

      if (!factory) return;

      try {
        const result = await callMethod<{
          brands: string[];
          total_count: number;
        }>("stock.get_factory_brands", {
          factory,
        });

        if (active) {
          setFactoryBrands(result.brands ?? []);
        }
      } catch (error) {
        console.error("Failed to load factory brands:", error);
      }
    }

    void loadFactoryBrands();

    return () => {
      active = false;
    };
  }, [factory]);

  // Use preloaded Sale Entry-eligible lots.
  // Apply Factory and Brand filters locally.
  const lots = React.useMemo<AvailableLot[]>(() => {
    return availableLots
      .filter((lot) => {
        if (factory && String(lot.factory ?? "") !== factory) {
          return false;
        }

        if (
          brand &&
          !String(lot.original_brand ?? "")
            .toLowerCase()
            .includes(brand.toLowerCase())
        ) {
          return false;
        }

        return true;
      })
      .map((lot) => ({
        name: String(lot.name ?? ""),
        lot_no: String(lot.lot_no ?? ""),
        factory: String(lot.factory ?? ""),
        original_brand: String(lot.original_brand ?? ""),
        bags: Number(lot.factory_bags ?? lot.bags ?? 0),
        net_kg_per_bag: Number(lot.net_kg_per_bag ?? 0),
        total_kgs: Number(lot.factory_quantity ?? lot.total_kgs ?? 0),
      }));
  }, [availableLots, factory, brand]);

  return (
    <form.Field name="batch_sale_items">
      {(rawField) => {
        const field = rawField as unknown as SaleItemsField;
        const items = Array.isArray(field.state.value) ? field.state.value : [];

        function updateItems(nextItems: SaleItem[]) {
          field.handleChange(nextItems);
        }

        function updateAllRates(rate: number) {
          updateItems(
            items.map((item) => ({
              ...item,
              sale_rate: rate,
            })),
          );
        }

        function toggleLot(lot: AvailableLot, checked: boolean) {
          if (checked) {
            if (items.some((item) => item.lot === lot.name)) return;

            updateItems([
              ...items,
              {
                lot: lot.name,
                sale_type: lot.sale_type ?? "Advance",
                sale_brand: lot.original_brand,
                sold_bags: Number(lot.bags ?? 0),
                net_kg_per_bag: Number(lot.net_kg_per_bag ?? 0),
                sale_rate: setAll ? Number(bulkRate || 0) : 0,
              },
            ]);
          } else {
            updateItems(items.filter((item) => item.lot !== lot.name));
          }
        }

        function updateRate(lotName: string, rate: number) {
          updateItems(
            items.map((item) =>
              item.lot === lotName ? { ...item, sale_rate: rate } : item,
            ),
          );
        }

        function updateSoldBags(lotName: string, value: number) {
          updateItems(
            items.map((item) =>
              item.lot === lotName ? { ...item, sold_bags: value } : item,
            ),
          );
        }

        function updateSoldQuantity(lotName: string, value: number) {
          updateItems(
            items.map((item) =>
              item.lot === lotName ? { ...item, sold_quantity: value } : item,
            ),
          );
        }

        function updateSaleType(lotName: string, saleType: SaleType) {
          updateItems(
            items.map((item) =>
              item.lot === lotName ? { ...item, sale_type: saleType } : item,
            ),
          );
        }

        const filteredLots = lots.filter((lot) =>
          lot.lot_no.toLowerCase().includes(search.toLowerCase()),
        );

        const totalBags = items.reduce(
          (sum, item) =>
            sum + Number(lots.find((lot) => lot.name === item.lot)?.bags ?? 0),
          0,
        );

        const totalSoldBags = items.reduce(
          (sum, item) => sum + Number(item.sold_bags || 0),
          0,
        );

        const totalAmount = items.reduce(
          (total, item) =>
            total +
            Number(item.sold_bags ?? 0) *
              Number(item.net_kg_per_bag ?? 0) *
              Number(item.sale_rate ?? 0),
          0,
        );

        return (
          <div className="overflow-hidden rounded-lg border bg-background">
            {/* Header */}
            <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold">Select Lots</h3>
                <p className="text-sm text-muted-foreground">
                  Select multiple lots and enter sale details for each lot.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={bulkRate}
                  onChange={(event) => {
                    const value = event.target.value;
                    setBulkRate(value);

                    if (setAll) {
                      updateAllRates(Number(value || 0));
                    }
                  }}
                  placeholder="Bulk rate"
                  className="h-8 w-28 text-right"
                />

                <div className="flex items-center gap-2 whitespace-nowrap">
                  <Checkbox
                    id="set-all-rates"
                    checked={setAll}
                    onCheckedChange={(checked) => {
                      const enabled = checked === true;
                      setSetAll(enabled);

                      if (enabled) {
                        updateAllRates(Number(bulkRate || 0));
                      }
                    }}
                  />

                  <label
                    htmlFor="set-all-rates"
                    className="cursor-pointer text-sm font-medium"
                  >
                    Set All
                  </label>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="space-y-3 p-3">
              {!factory && !brand ? (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Select a Factory or Brand to view available lots.
                </div>
              ) : (
                <>
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by Lot No..."
                    className="h-8 max-w-sm"
                  />

                  {filteredLots.length === 0 && (
                    <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                      No available lots found.
                    </div>
                  )}

                  {filteredLots.length > 0 && (
                    <div className="min-w-0 overflow-x-auto rounded-md border">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50">
                          <tr className="border-b">
                            <th className="w-10 px-3 py-2 text-center">
                              Select
                            </th>
                            <th className="px-3 py-2 text-left">Lot No.</th>
                            <th className="px-3 py-2 text-left">Brand</th>
                            <th className="px-3 py-2 text-right">Bags</th>
                            <th className="px-3 py-2 text-right">Kgs/Bag</th>
                            <th className="px-3 py-2 text-right">Total KG</th>
                            <th className="px-3 py-2 text-left">Type</th>
                            <th className="w-28 px-3 py-2 text-right">
                              Sold Bags
                            </th>

                            <th className="w-32 px-3 py-2 text-right">
                              Sale Rate
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {filteredLots.map((lot) => {
                            const selected = items.find(
                              (item) => item.lot === lot.name,
                            );

                            return (
                              <tr
                                key={lot.name}
                                className="border-b last:border-0 hover:bg-muted/30"
                              >
                                <td className="px-3 py-1.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={!!selected}
                                    onChange={(event) =>
                                      toggleLot(lot, event.target.checked)
                                    }
                                    className="size-4 accent-primary"
                                  />
                                </td>

                                <td className="px-3 py-1.5 font-medium">
                                  {lot.lot_no}
                                </td>

                                <td className="px-3 py-1.5">
                                  <Select
                                    value={
                                      selected?.sale_brand ?? lot.original_brand
                                    }
                                    onValueChange={(value) => {
                                      updateItems(
                                        items.map((item) =>
                                          item.lot === lot.name
                                            ? { ...item, sale_brand: value }
                                            : item,
                                        ),
                                      );
                                    }}
                                  >
                                    <SelectTrigger className="h-8 w-36">
                                      <SelectValue placeholder="Select Brand" />
                                    </SelectTrigger>

                                    <SelectContent>
                                      {factoryBrands.map((factoryBrand) => (
                                        <SelectItem
                                          key={factoryBrand}
                                          value={factoryBrand}
                                        >
                                          {factoryBrand}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </td>

                                <td className="px-3 py-1.5 text-right tabular-nums">
                                  {lot.bags}
                                </td>

                                <td className="px-3 py-1.5 text-right tabular-nums">
                                  {lot.net_kg_per_bag}
                                </td>

                                <td className="px-3 py-1.5 text-right tabular-nums">
                                  {Number(lot.total_kgs).toFixed(3)}
                                </td>

                                {/* Sale Type */}
                                <td className="px-3 py-1.5">
                                  <Select
                                    value={
                                      selected?.sale_type ??
                                      lot.sale_type ??
                                      "Advance"
                                    }
                                    onValueChange={(value: SaleType) =>
                                      updateSaleType(lot.name, value)
                                    }
                                  >
                                    <SelectTrigger className="h-8 w-28">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="Bid">Bid</SelectItem>
                                      <SelectItem value="Advance">
                                        Advance
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </td>

                                {/* Sold Bags */}
                                <td className="px-3 py-1.5">
                                  {selected ? (
                                    <Input
                                      type="number"
                                      min={0}
                                      max={lot.bags}
                                      step="1"
                                      value={String(selected.sold_bags)}
                                      onChange={(event) =>
                                        updateSoldBags(
                                          lot.name,
                                          Number(event.target.value || 0),
                                        )
                                      }
                                      className="h-8 text-right"
                                      placeholder="0"
                                    />
                                  ) : (
                                    <span className="block text-right text-muted-foreground">
                                      —
                                    </span>
                                  )}
                                </td>

                                {/* Sale Rate */}
                                <td className="px-3 py-1.5">
                                  {selected ? (
                                    <Input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      value={String(selected.sale_rate)}
                                      onChange={(event) =>
                                        updateRate(
                                          lot.name,
                                          Number(event.target.value || 0),
                                        )
                                      }
                                      className="h-8 text-right"
                                      placeholder="0.00"
                                    />
                                  ) : (
                                    <span className="block text-right text-muted-foreground">
                                      —
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 gap-px border-t bg-border md:grid-cols-3">
              <div className="bg-background px-4 py-2">
                <p className="text-xs text-muted-foreground">Selected Lots</p>
                <p className="text-lg font-semibold tabular-nums">
                  {items.length}
                </p>
              </div>

              <div className="bg-background px-4 py-2">
                <p className="text-xs text-muted-foreground">Sold Bags</p>
                <p className="text-lg font-semibold tabular-nums">
                  {totalSoldBags}
                </p>
              </div>

              <div className="bg-background px-4 py-2 text-right">
                <p className="text-xs text-muted-foreground">Total Amount</p>
                <p className="text-lg font-semibold tabular-nums">
                  ₹
                  {totalAmount.toLocaleString("en-IN", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>
          </div>
        );
      }}
    </form.Field>
  );
}

// -----------------------------------------------------------------------------
// Batch Sale Form
// -----------------------------------------------------------------------------

export function BatchSaleFields({ form, availableLots }: BatchSaleFormProps) {
  return (
    <div className="space-y-2">
      <FormSection title="Sale Details">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <form.Field name="sale_date">
            {(field) => (
              <FieldRow label="Sale Date" required>
                <DateField
                  id={field.name}
                  name={field.name}
                  value={String(field.state.value ?? "")}
                  onChange={field.handleChange}
                  className="w-full"
                />
              </FieldRow>
            )}
          </form.Field>

          <form.Field name="broker">
            {(field) => (
              <FieldRow label="Broker" required>
                <LinkField
                  value={String(field.state.value ?? "")}
                  onChange={field.handleChange}
                  doctype="Broker"
                  pageSize={10}
                  className="w-full"
                />
              </FieldRow>
            )}
          </form.Field>
        </div>
      </FormSection>

      <FormSection
        title="Lot Filters"
        description="Filter available lots by Factory and Brand."
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <form.Field name="factory">
            {(field) => (
              <FieldRow label="Factory">
                <LinkField
                  value={String(field.state.value ?? "")}
                  onChange={field.handleChange}
                  doctype="Factory"
                  titleField="factory_name"
                  pageSize={10}
                  className="w-full"
                />
              </FieldRow>
            )}
          </form.Field>

          <form.Field name="brand">
            {(field) => (
              <FieldRow label="Brand">
                <LinkField
                  value={String(field.state.value ?? "")}
                  onChange={field.handleChange}
                  doctype="Brand"
                  pageSize={50}
                  className="w-full"
                />
              </FieldRow>
            )}
          </form.Field>
        </div>
      </FormSection>

      <form.Subscribe
        selector={(state) => ({
          factory: state.values.factory,
          brand: state.values.brand,
        })}
      >
        {(filters) => (
          <LotSelectionPanel
            form={form}
            availableLots={availableLots}
            factory={String(filters.factory ?? "")}
            brand={String(filters.brand ?? "")}
          />
        )}
      </form.Subscribe>
    </div>
  );
}
