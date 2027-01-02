import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type FactoryOption = {
  name: string;
  title: string;
};

type Props = {
  factory: string;
  factories: FactoryOption[];
  canSelectAll: boolean;
  onChange: (factory: string) => void;
};

export function TeaTestingFactoryFilter({
  factory,
  factories,
  canSelectAll,
  onChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border bg-card px-3 py-2 print:hidden">
      <label className="text-sm font-medium" htmlFor="tea-testing-factory">
        Factory
      </label>
      <Select value={factory} onValueChange={onChange}>
        <SelectTrigger id="tea-testing-factory" className="w-[240px]">
          <SelectValue placeholder="Select Factory" />
        </SelectTrigger>
        <SelectContent>
          {canSelectAll && <SelectItem value="All">All Factories</SelectItem>}
          {factories.map((item) => (
            <SelectItem key={item.name} value={item.name}>
              {item.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
