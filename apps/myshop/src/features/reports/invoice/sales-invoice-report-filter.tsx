import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import DateField from "@/components/doctype/fields/date-field";

type SalesInvoiceReportFilterProps = {
  fromDate: string;
  toDate: string;
  buyer: string;
  broker: string;
  status: string;
  buyers: [string, string][];
  brokers: [string, string][];

  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onBuyerChange: (value: string) => void;
  onBrokerChange: (value: string) => void;
  onStatusChange: (value: string) => void;

  onApply: () => void;
  onReset: () => void;
};

export function SalesInvoiceReportFilter({
  fromDate,
  toDate,
  buyer,
  broker,
  status,
  buyers,
  brokers,
  onFromDateChange,
  onToDateChange,
  onBuyerChange,
  onBrokerChange,
  onStatusChange,
  onApply,
  onReset,
}: SalesInvoiceReportFilterProps) {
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

        {/* Buyer */}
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

        {/* Broker */}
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

        {/* Status */}
        <div className="min-w-0 flex-1 space-y-2">
          <label className="text-sm font-medium">Status</label>
          <Select value={status} onValueChange={onStatusChange}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select Status" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="All">All Status</SelectItem>
              <SelectItem value="Draft">Draft</SelectItem>
              <SelectItem value="Confirmed">Confirmed</SelectItem>
              <SelectItem value="Cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <Button type="button" onClick={onApply} disabled={invalidDateRange}>
            Apply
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
