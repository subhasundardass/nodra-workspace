import { Button } from "@/components/ui/button";
import DateField from "@/components/doctype/fields/date-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type BuyerLedgerBuyer = { buyer: string; buyer_title: string };
type Props = {
  buyer: string;
  fromDate: string;
  toDate: string;
  buyers: BuyerLedgerBuyer[];
  loading?: boolean;
  openingBalance?: number | null;
  closingBalance?: number | null;
  onBuyerChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onApply: () => void;
  onReset: () => void;
};
function formatAmount(value: number) {
  return Number(value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function BuyerLedgerFilter({
  buyer,
  fromDate,
  toDate,
  buyers,
  loading = false,
  openingBalance,
  closingBalance,
  onBuyerChange,
  onFromDateChange,
  onToDateChange,
  onApply,
  onReset,
}: Props) {
  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);
  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">Buyer</label>
          <Select value={buyer} onValueChange={onBuyerChange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select Buyer" />
            </SelectTrigger>
            <SelectContent>
              {buyers.map((option) => (
                <SelectItem key={option.buyer} value={option.buyer}>
                  {option.buyer_title || option.buyer}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">From Date</label>
          <DateField value={fromDate} onChange={onFromDateChange} />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">To Date</label>
          <DateField value={toDate} onChange={onToDateChange} />
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            onClick={onApply}
            disabled={loading || !buyer || invalidDateRange}
          >
            Filter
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
      {openingBalance !== null && openingBalance !== undefined && (
        <div className="flex flex-wrap justify-between gap-6 border-t pt-3 text-sm">
          <div>
            <span className="text-muted-foreground">Opening Balance: </span>
            <strong className="tabular-nums">
              {formatAmount(openingBalance)}
            </strong>
          </div>
          <div>
            <span className="text-muted-foreground">Closing Balance: </span>
            <strong className="tabular-nums">
              {formatAmount(closingBalance ?? openingBalance)}
            </strong>
          </div>
        </div>
      )}
    </div>
  );
}
