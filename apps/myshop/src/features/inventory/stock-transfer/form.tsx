import * as React from "react";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

import { Plus, Trash2 } from "lucide-react";

import { callMethod } from "@/lib/call-method";
import { DateField } from "@/components/doctype/fields/date-field";
import { LinkField } from "@/components/doctype/fields/link-field";

import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";

interface StockTransferFormProps {
  form: NodraForm;
}

interface AvailableLot {
  lot: string;
  lot_no: string;
  available_bags: number;
  available_quantity: number;
  net_kg_per_bag: number;
}

interface TransferItem {
  lot: string;
  available_bags: number;
  available_quantity: number;
  transfer_bags: number;
  transfer_quantity: number;
  received_bags: number;
  received_quantity: number;
}

interface TransferItemsField {
  state: {
    value: TransferItem[];
  };
  handleChange: (value: TransferItem[]) => void;
}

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

function LocationFields({
  form,
  prefix,
}: {
  form: NodraForm;
  prefix: "source" | "destination";
}) {
  const typeField = `${prefix}_location_type` as
    "source_location_type" | "destination_location_type";

  const factoryField = `${prefix}_factory` as
    "source_factory" | "destination_factory";

  const warehouseField = `${prefix}_warehouse` as
    "source_warehouse" | "destination_warehouse";

  return (
    <div className="space-y-3">
      <form.Field name={typeField}>
        {(field) => (
          <FieldRow label="Location Type" required>
            <select
              value={String(field.state.value ?? "")}
              onChange={(event) => {
                field.handleChange(event.target.value);
                form.setFieldValue(factoryField, "");
                form.setFieldValue(warehouseField, "");
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select Type</option>
              <option value="Factory">Factory</option>
              <option value="Warehouse">Warehouse</option>
            </select>
          </FieldRow>
        )}
      </form.Field>

      <form.Subscribe selector={(state) => state.values[typeField]}>
        {(type) => (
          <form.Field
            name={type === "Warehouse" ? warehouseField : factoryField}
          >
            {(field) => (
              <FieldRow label="Location" required>
                {type === "Factory" ? (
                  <LinkField
                    value={String(field.state.value ?? "")}
                    onChange={field.handleChange}
                    doctype="Factory"
                    className="w-full"
                    disabled={false}
                  />
                ) : type === "Warehouse" ? (
                  <LinkField
                    value={String(field.state.value ?? "")}
                    onChange={field.handleChange}
                    doctype="Warehouse"
                    className="w-full"
                    disabled={false}
                  />
                ) : (
                  <Input
                    disabled
                    placeholder="Select location type first"
                    className="w-full"
                  />
                )}
              </FieldRow>
            )}
          </form.Field>
        )}
      </form.Subscribe>
    </div>
  );
}

function StockSelectionPanel({
  form,
  sourceType,
  sourceFactory,
  sourceWarehouse,
}: {
  form: NodraForm;
  sourceType: string;
  sourceFactory: string;
  sourceWarehouse: string;
}) {
  const [lots, setLots] = React.useState<AvailableLot[]>([]);
  const [search, setSearch] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const sourceName = sourceType === "Factory" ? sourceFactory : sourceWarehouse;

  React.useEffect(() => {
    let active = true;

    setLots([]);
    setSearch("");
    setError("");

    if (!sourceType || !sourceName) return;

    async function loadStock() {
      setLoading(true);

      try {
        const result = await callMethod<{
          documents: AvailableLot[];
          total_count: number;
        }>("stock.transfer.available_lots", {
          location_type: sourceType,
          factory: sourceType === "Factory" ? sourceName : "",
          warehouse: sourceType === "Warehouse" ? sourceName : "",
        });

        if (active) {
          setLots(result.documents ?? []);
        }
      } catch (error) {
        console.error("Failed to load available stock:", error);

        if (active) {
          setError("Unable to load available stock.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadStock();

    return () => {
      active = false;
    };
  }, [sourceType, sourceName]);

  return (
    <form.Field name="transfer_items">
      {(rawField) => {
        const field = rawField as unknown as TransferItemsField;
        const items = Array.isArray(field.state.value) ? field.state.value : [];

        const filteredLots = lots.filter((lot) =>
          lot.lot_no.toLowerCase().includes(search.toLowerCase()),
        );

        const totalBags = items.reduce(
          (sum, item) => sum + Number(item.transfer_bags || 0),
          0,
        );

        const totalQuantity = items.reduce(
          (sum, item) => sum + Number(item.transfer_quantity || 0),
          0,
        );

        function updateItems(nextItems: TransferItem[]) {
          field.handleChange(nextItems);

          form.setFieldValue(
            "bags",
            nextItems.reduce(
              (sum, item) => sum + Number(item.transfer_bags || 0),
              0,
            ),
          );

          form.setFieldValue(
            "quantity",
            Number(
              nextItems
                .reduce(
                  (sum, item) => sum + Number(item.transfer_quantity || 0),
                  0,
                )
                .toFixed(3),
            ),
          );
        }

        function toggleLot(lot: AvailableLot, checked: boolean) {
          if (checked) {
            const exists = items.some((item) => item.lot === lot.lot);
            if (exists) return;

            updateItems([
              ...items,
              {
                lot: lot.lot,
                available_bags: lot.available_bags,
                available_quantity: lot.available_quantity,
                transfer_bags: 0,
                transfer_quantity: 0,
                received_bags: 0,
                received_quantity: 0,
              },
            ]);
          } else {
            updateItems(items.filter((item) => item.lot !== lot.lot));
          }
        }

        function updateBags(lot: AvailableLot, bags: number) {
          const transferBags = Math.min(
            lot.available_bags,
            Math.max(0, Math.floor(bags)),
          );

          const transferQuantity = Number(
            (transferBags * lot.net_kg_per_bag).toFixed(3),
          );

          updateItems(
            items.map((item) =>
              item.lot === lot.lot
                ? {
                    ...item,
                    transfer_bags: transferBags,
                    transfer_quantity: transferQuantity,
                  }
                : item,
            ),
          );
        }

        return (
          <FormSection
            title="Select Stock"
            description="Select the lots you want to transfer and enter the number of bags."
          >
            {!sourceName ? (
              <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                Select a source location first to view available stock.
              </div>
            ) : (
              <>
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by Lot No..."
                  className="max-w-sm"
                />

                {loading && (
                  <p className="text-sm text-muted-foreground">
                    Loading available stock...
                  </p>
                )}

                {error && <p className="text-sm text-destructive">{error}</p>}

                {!loading && !error && filteredLots.length === 0 && (
                  <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                    No available lots found.
                  </div>
                )}

                {!loading && filteredLots.length > 0 && (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/50">
                        <tr className="border-b">
                          <th className="w-10 px-3 py-2 text-center">Select</th>
                          <th className="px-3 py-2 text-left">Lot No</th>
                          <th className="px-3 py-2 text-right">
                            Available Bags
                          </th>
                          <th className="px-3 py-2 text-right">Kgs/bag</th>
                          <th className="px-3 py-2 text-right">Available KG</th>
                          <th className="w-32 px-3 py-2 text-right">
                            Transfer Bags
                          </th>
                          <th className="px-3 py-2 text-right">Transfer KG</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredLots.map((lot) => {
                          const selected = items.find(
                            (item) => item.lot === lot.lot,
                          );

                          return (
                            <tr
                              key={lot.lot}
                              className="border-b last:border-0"
                            >
                              <td className="px-3 py-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={!!selected}
                                  onChange={(event) =>
                                    toggleLot(lot, event.target.checked)
                                  }
                                  className="size-4 accent-primary"
                                />
                              </td>

                              <td className="px-3 py-2 font-medium">
                                {lot.lot_no}
                              </td>

                              <td className="px-3 py-2 text-right tabular-nums">
                                {lot.available_bags}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {lot.net_kg_per_bag.toFixed(3)}
                              </td>

                              <td className="px-3 py-2 text-right tabular-nums">
                                {Number(lot.available_quantity).toFixed(3)}
                              </td>

                              <td className="px-3 py-2">
                                {selected ? (
                                  <Input
                                    type="number"
                                    min={0}
                                    max={lot.available_bags}
                                    step={1}
                                    value={String(selected.transfer_bags)}
                                    onChange={(event) =>
                                      updateBags(
                                        lot,
                                        Number(event.target.value || 0),
                                      )
                                    }
                                    className="h-8 text-right"
                                  />
                                ) : (
                                  <span className="block text-right text-muted-foreground">
                                    —
                                  </span>
                                )}
                              </td>

                              <td className="px-3 py-2 text-right tabular-nums font-bold">
                                {selected
                                  ? selected.transfer_quantity.toFixed(3)
                                  : "—"}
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

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground">Total Bags</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {totalBags}
                </p>
              </div>

              <div className="rounded-md bg-muted/50 p-3">
                <p className="text-xs text-muted-foreground">Total KGs</p>
                <p className="text-2xl font-semibold tabular-nums">
                  {totalQuantity.toFixed(3)}
                </p>
              </div>
            </div>
          </FormSection>
        );
      }}
    </form.Field>
  );
}

export function StockTransferForm({ form }: StockTransferFormProps) {
  return (
    <div className="space-y-2">
      {/* 1. Transfer Details */}
      <FormSection title="Transfer Details">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <form.Field name="transfer_date">
            {(field) => (
              <FieldRow label="Transfer Date" required>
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

          <form.Field name="vehicle_no">
            {(field) => (
              <FieldRow label="Vehicle No">
                <Input
                  value={String(field.state.value ?? "")}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter vehicle number"
                />
              </FieldRow>
            )}
          </form.Field>
        </div>

        {/* <div className="col-span-1 space-y-3 md:col-span-2">
          <h3 className="text-sm font-semibold">Transfer From</h3>
          <LocationFields form={form} prefix="source" />
        </div> */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <FormSection
            title="Transfer From"
            description="Select the source location."
          >
            <LocationFields form={form} prefix="source" />
          </FormSection>

          <FormSection
            title="Transfer To"
            description="Select the destination location."
          >
            <LocationFields form={form} prefix="destination" />
          </FormSection>
        </div>
      </FormSection>

      {/* 2. Available Stock */}
      <form.Subscribe
        selector={(state) => ({
          type: state.values.source_location_type,
          factory: state.values.source_factory,
          warehouse: state.values.source_warehouse,
        })}
      >
        {(source) => (
          <StockSelectionPanel
            form={form}
            sourceType={String(source.type ?? "")}
            sourceFactory={String(source.factory ?? "")}
            sourceWarehouse={String(source.warehouse ?? "")}
          />
        )}
      </form.Subscribe>
    </div>
  );
}
