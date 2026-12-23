import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { DateField } from "@/components/doctype/fields/date-field";
import { LinkField } from "@/components/doctype/fields/link-field";
import { Input } from "@/components/ui/input";
import { callMethod } from "@/lib/call-method";

type AvailableLot = {
  lot: string;
  lot_no: string;
  available_bags: number;
  available_quantity: number;
  net_kg_per_bag: number;
  original_brand: string;
};

type TransferItem = {
  lot: string;
  brand: string;
  available_bags: number;
  available_quantity: number;
  net_kg_per_bag: number;
  transfer_bags: number;
  transfer_quantity: number;
};

type TableField = {
  state: { value: TransferItem[] };
  handleChange: (value: TransferItem[]) => void;
};

function FormField({ label, children, required = false }: {
  label: string; children: ReactNode; required?: boolean;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[120px_minmax(0,1fr)] items-center gap-3">
      <label className="min-w-0 text-sm font-medium text-foreground">
        {label}
        {required && <span className="ml-1 text-destructive">*</span>}
      </label>
      <div className="min-w-0 *:w-full">{children}</div>
    </div>
  );
}

export function AuctionTransferFields({ form }: { form: NodraForm }) {
  const [factory, setFactory] = useState("");
  const [lots, setLots] = useState<AvailableLot[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    setLots([]);
    setBrands([]);
    setLoadError("");
    form.setFieldValue("transfer_items", []);
    if (!factory) { setLoading(false); return; }

    setLoading(true);
    Promise.all([
      callMethod<{ documents: AvailableLot[] }>("auction.get_available_lots", { factory }),
      callMethod<{ brands: string[] }>("stock.get_factory_brands", { factory }),
    ]).then(([lotResult, brandResult]) => {
      if (!active) return;
      setLots(lotResult.documents ?? []);
      setBrands(brandResult.brands ?? []);
    }).catch((error) => {
      if (active) setLoadError(error instanceof Error ? error.message : "Unable to load factory lots.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [factory, form]);

  const filteredLots = useMemo(() => {
    const query = search.trim().toLowerCase();
    return lots.filter((lot) => !query ||
      lot.lot_no.toLowerCase().includes(query) ||
      lot.lot.toLowerCase().includes(query) ||
      lot.original_brand.toLowerCase().includes(query));
  }, [lots, search]);

  return <div className="space-y-5">
    <section className="w-full min-w-0 space-y-4 rounded-lg border bg-card p-4 md:p-5">
      <h3 className="text-base font-semibold">Transfer Details</h3>
      <div className="grid w-full min-w-0 grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
        <form.Field name="transfer_date">{(field) => <FormField label="Transfer Date" required>
          <DateField name="transfer_date" value={String(field.state.value ?? "")} onChange={field.handleChange} required className="w-full" />
        </FormField>}</form.Field>
        <form.Field name="source_factory">{(field) => <FormField label="Source Factory" required>
          <LinkField doctype="Factory" value={String(field.state.value ?? "")} onChange={(value) => {
            field.handleChange(value); setFactory(value);
          }} required className="w-full" />
        </FormField>}</form.Field>
        <form.Field name="broker">{(field) => <FormField label="Broker" required>
          <LinkField doctype="Broker" value={String(field.state.value ?? "")} onChange={field.handleChange} required className="w-full" />
        </FormField>}</form.Field>
        <form.Field name="auction_centre">{(field) => <FormField label="Auction Centre" required>
          <LinkField doctype="AuctionHouse" value={String(field.state.value ?? "")} onChange={field.handleChange} filters={{ is_active: true }} required className="w-full" />
        </FormField>}</form.Field>
        <form.Field name="warehouse">{(field) => <FormField label="Destination Warehouse" required>
          <LinkField doctype="Warehouse" value={String(field.state.value ?? "")} onChange={field.handleChange} required className="w-full" />
        </FormField>}</form.Field>
        <form.Field name="vehicle_no">{(field) => <FormField label="Vehicle No">
          <Input value={String(field.state.value ?? "")} onChange={(event) => field.handleChange(event.target.value)} />
        </FormField>}</form.Field>
        <form.Field name="remarks">{(field) => <FormField label="Remarks">
          <Input value={String(field.state.value ?? "")} onChange={(event) => field.handleChange(event.target.value)} />
        </FormField>}</form.Field>
      </div>
    </section>

    <section className="w-full min-w-0 space-y-4 rounded-lg border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-sm font-semibold">Available Factory Lots</h3>
          <p className="text-xs text-muted-foreground">Select multiple lots. Change brand, bags and quantity for each selected lot.</p></div>
        <span className="text-xs text-muted-foreground">{lots.length} available</span>
      </div>
      {!factory ? <p className="py-8 text-center text-sm text-muted-foreground">Select a source factory to view its available lots.</p> :
        loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading available lots...</p> :
        loadError ? <p className="py-4 text-sm text-destructive">{loadError}</p> :
        lots.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No available lots in this factory.</p> :
        <>
          <Input placeholder="Search lot or brand..." value={search} onChange={(event) => setSearch(event.target.value)} className="max-w-sm" />
          <div className="overflow-x-auto rounded border">
            <table className="w-full min-w-[850px] text-sm">
              <thead className="bg-muted/50"><tr>
                <th className="w-10 px-3 py-2 text-left"></th><th className="px-3 py-2 text-left">Lot</th>
                <th className="px-3 py-2 text-left">Brand</th><th className="px-3 py-2 text-right">Available Bags</th>
                <th className="px-3 py-2 text-right">Transfer Bags</th><th className="px-3 py-2 text-right">Available KG</th>
                <th className="px-3 py-2 text-right">Transfer KG</th>
              </tr></thead>
              <tbody>
                {filteredLots.map((lot) => <form.Field key={lot.lot} name="transfer_items">{(rawField) => {
                  const field = rawField as unknown as TableField;
                  const items = Array.isArray(field.state.value) ? field.state.value : [];
                  const selected = items.find((item) => item.lot === lot.lot);
                  const update = (next: TransferItem[]) => field.handleChange(next);
                  const toggle = (checked: boolean) => {
                    if (checked) update([...items, {
                      lot: lot.lot, brand: lot.original_brand || brands[0] || "",
                      available_bags: lot.available_bags, available_quantity: lot.available_quantity,
                      net_kg_per_bag: lot.net_kg_per_bag, transfer_bags: lot.available_bags,
                      transfer_quantity: lot.available_quantity,
                    }]);
                    else update(items.filter((item) => item.lot !== lot.lot));
                  };
                  const patch = (changes: Partial<TransferItem>) => update(items.map((item) =>
                    item.lot === lot.lot ? { ...item, ...changes } : item));
                  return <tr key={lot.lot} className="border-t">
                    <td className="px-3 py-2"><input type="checkbox" checked={Boolean(selected)} onChange={(event) => toggle(event.target.checked)} aria-label={"Select " + lot.lot_no} /></td>
                    <td className="px-3 py-2 font-medium">{lot.lot_no}</td>
                    <td className="px-3 py-2">{selected ? <select className="h-8 w-40 rounded-md border bg-background px-2" value={selected.brand}
                      onChange={(event) => patch({ brand: event.target.value })}>
                      {brands.map((brand) => <option key={brand} value={brand}>{brand}</option>)}
                    </select> : <span>{lot.original_brand || "—"}</span>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{lot.available_bags}</td>
                    <td className="px-3 py-2 text-right">{selected ? <Input type="number" min="1" max={lot.available_bags} step="1"
                      className="ml-auto h-8 w-24 text-right" value={String(selected.transfer_bags)} onChange={(event) => {
                        const bags = Number(event.target.value);
                        const kg = lot.net_kg_per_bag > 0 ? Number((bags * lot.net_kg_per_bag).toFixed(3)) :
                          Number((lot.available_quantity * bags / Math.max(lot.available_bags, 1)).toFixed(3));
                        patch({ transfer_bags: bags, transfer_quantity: kg });
                      }} /> : "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{lot.available_quantity.toFixed(3)}</td>
                    <td className="px-3 py-2 text-right">{selected ? <Input type="number" min="0.001" max={lot.available_quantity} step="0.001"
                      className="ml-auto h-8 w-28 text-right" value={String(selected.transfer_quantity)}
                      onChange={(event) => patch({ transfer_quantity: Number(event.target.value) })} /> : "—"}</td>
                  </tr>;
                }}</form.Field>)}
              </tbody>
            </table>
          </div>
        </>
      }
      <form.Field name="transfer_items">{(rawField) => {
        const field = rawField as unknown as TableField;
        const items = Array.isArray(field.state.value) ? field.state.value : [];
        const bags = items.reduce((sum, item) => sum + (Number(item.transfer_bags) || 0), 0);
        const kg = items.reduce((sum, item) => sum + (Number(item.transfer_quantity) || 0), 0);
        return <div className="flex flex-wrap justify-end gap-5 border-t pt-3 text-sm">
          <span>Selected Lots: <strong>{items.length}</strong></span>
          <span>Total Bags: <strong>{bags}</strong></span>
          <span>Total KG: <strong>{kg.toFixed(3)}</strong></span>
        </div>;
      }}</form.Field>
    </section>
  </div>;
}
