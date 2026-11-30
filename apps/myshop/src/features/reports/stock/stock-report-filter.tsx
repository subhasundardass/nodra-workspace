import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type StockReportFilterProps = {
  locationType: "Factory" | "Warehouse";
  location: string;
  locations: string[];
  onLocationTypeChange: (value: "Factory" | "Warehouse") => void;
  onLocationChange: (value: string) => void;
  onApply: () => void;
  onReset: () => void;
};

export function StockReportFilter({
  locationType,
  location,
  locations,
  onLocationTypeChange,
  onLocationChange,
  onApply,
  onReset,
}: StockReportFilterProps) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-2">
        <Label>Location Type</Label>
        <Select
          value={locationType}
          onValueChange={(value) =>
            onLocationTypeChange(value as "Factory" | "Warehouse")
          }
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Select type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Factory">Factory</SelectItem>
            <SelectItem value="Warehouse">Warehouse</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>{locationType}</Label>
        <Select value={location} onValueChange={onLocationChange}>
          <SelectTrigger className="w-[220px]">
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

      <Button onClick={onApply}>Apply</Button>
      <Button variant="outline" onClick={onReset}>
        Reset
      </Button>
    </div>
  );
}
