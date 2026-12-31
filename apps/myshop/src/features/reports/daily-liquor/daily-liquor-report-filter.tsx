import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DateField from "@/components/doctype/fields/date-field";

type FactoryOption = { name: string; title: string };
type Props = {
  date: string; factory: string; factories: FactoryOption[]; showAllBrands: boolean;
  onDateChange: (value: string) => void; onFactoryChange: (value: string) => void;
  onShowAllBrandsChange: (value: boolean) => void; onGenerate: () => void;
};
export function DailyLiquorReportFilter(props: Props) {
  return <div className="rounded-lg border bg-card p-4 print:hidden">
    <div className="flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1 space-y-2"><label className="text-sm font-medium">Date</label><DateField value={props.date} onChange={props.onDateChange} /></div>
      <div className="min-w-0 flex-1 space-y-2"><label className="text-sm font-medium">Select Factory</label>
        <Select value={props.factory} onValueChange={props.onFactoryChange}><SelectTrigger className="w-full"><SelectValue placeholder="Select Factory" /></SelectTrigger><SelectContent>
          <SelectItem value="All">All Factories</SelectItem>{props.factories.map((f) => <SelectItem key={f.name} value={f.name}>{f.title}</SelectItem>)}
        </SelectContent></Select>
      </div>
      <div className="flex h-10 items-center gap-2"><Checkbox id="daily-liquor-show-all" checked={props.showAllBrands} onCheckedChange={(v) => props.onShowAllBrandsChange(v === true)} /><label htmlFor="daily-liquor-show-all" className="text-sm font-medium">Show All Brand?</label></div>
      <Button type="button" onClick={props.onGenerate} disabled={!props.date}>Generate</Button>
    </div>
  </div>;
}
