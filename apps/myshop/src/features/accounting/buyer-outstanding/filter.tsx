import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import DateField from "@/components/doctype/fields/date-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type BuyerOutstandingFilterProps = {
  date: string;
  broker: string;
  buyer: string;
  isBillWise: boolean;
  brokers: [string, string][];
  buyers: [string, string][];
  onDateChange: (value: string) => void;
  onBrokerChange: (value: string) => void;
  onBuyerChange: (value: string) => void;
  onIsBillWiseChange: (value: boolean) => void;
  onApply: () => void;
  onReset: () => void;
};

export function BuyerOutstandingFilter({
  date,
  broker,
  buyer,
  isBillWise,
  brokers,
  buyers,
  onDateChange,
  onBrokerChange,
  onBuyerChange,
  onIsBillWiseChange,
  onApply,
  onReset,
}: BuyerOutstandingFilterProps) {
  return (
    <div className="flex flex-wrap items-end gap-4 rounded-lg border bg-card p-4 print:hidden">
      <div className="min-w-0 flex-1 space-y-2">
        <label className="text-sm font-medium">Date</label>
        <DateField value={date} onChange={onDateChange} />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <label className="text-sm font-medium">Broker</label>
        <Select value={broker} onValueChange={onBrokerChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select Broker" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Brokers</SelectItem>
            {brokers.map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <label className="text-sm font-medium">Buyer</label>
        <Select value={buyer} onValueChange={onBuyerChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select Buyer" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="All">All Buyers</SelectItem>
            {buyers.map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <label className="flex h-10 items-center gap-2 whitespace-nowrap text-sm font-medium">
        <Checkbox
          checked={isBillWise}
          onCheckedChange={(checked) => onIsBillWiseChange(checked === true)}
        />
        Bill Wise
      </label>

      <div className="flex gap-2">
        <Button type="button" onClick={onApply}>
          Filter
        </Button>
        <Button type="button" variant="outline" onClick={onReset}>
          Reset
        </Button>
      </div>
    </div>
  );
}
