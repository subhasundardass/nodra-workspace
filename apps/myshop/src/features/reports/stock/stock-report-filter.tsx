import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import DateField from "@/components/doctype/fields/date-field";

type StockReportFilterProps = {
  locationType: "Factory" | "Warehouse";
  location: string;
  locations: string[];
  fromDate: string;
  toDate: string;
  onLocationTypeChange: (value: "Factory" | "Warehouse") => void;
  onLocationChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onGenerate: () => void;
  onReset: () => void;
};

export function StockReportFilter({
  locationType,
  location,
  locations,
  fromDate,
  toDate,
  onLocationTypeChange,
  onLocationChange,
  onFromDateChange,
  onToDateChange,
  onGenerate,
  onReset,
}: StockReportFilterProps) {
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4 print:hidden">
      <div className="flex flex-wrap items-end gap-4">
        {/* From Date */}
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">From Date</label>
          <DateField value={fromDate} onChange={onFromDateChange} />
        </div>

        {/* To Date */}
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">To Date</label>
          <DateField value={toDate} onChange={onToDateChange} />
        </div>

        {/* Location Type */}
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">Location Type</label>
          <Select
            value={locationType}
            onValueChange={(value) =>
              onLocationTypeChange(value as "Factory" | "Warehouse")
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select Type" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="Factory">Factory</SelectItem>
              <SelectItem value="Warehouse">Warehouse</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Location */}
        <div className="min-w-0 flex-[1.5] space-y-2">
          <label className="text-sm font-medium">{locationType}</label>

          <Select value={location} onValueChange={onLocationChange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={`Select ${locationType}`} />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="All">All {locationType}s</SelectItem>

              {locations.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <Button type="button" onClick={onGenerate} disabled={invalidDateRange}>
            Generate
          </Button>

          <Button type="button" variant="outline" onClick={onReset}>
            Reset
          </Button>
        </div>
      </div>

      {invalidDateRange && (
        <p className="text-sm text-destructive">
          From Date cannot be greater than To Date.
        </p>
      )}
    </div>
  );
}
