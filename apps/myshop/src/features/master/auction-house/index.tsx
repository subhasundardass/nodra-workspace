import * as React from "react";
import { Plus } from "lucide-react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { DataTable } from "@/components/ui/table/data-table";
import { useDataTable } from "@/hooks/use-data-table";
import { GlobalToolbar } from "@/components/toolbar";
import { getQueryClient } from "@/lib/query-client";

import { auctionHousesQueryOptions, createAuctionHouse } from "./auction-house.api";
import { createColumns } from "./columns";
import AuctionHouseFormSheet, { type AuctionHouseFormValues } from "./form";

export default function AuctionHouseList() {
  const [formOpen, setFormOpen] = React.useState(false);
  const columns = React.useMemo(() => createColumns(), []);
  const { data: auctionHouses } = useSuspenseQuery(auctionHousesQueryOptions());

  const createMutation = useMutation({
    mutationFn: (values: AuctionHouseFormValues) => createAuctionHouse(values),
    onSuccess: async () => {
      toast.success("Auction house created successfully!");
      await getQueryClient().invalidateQueries({ queryKey: ["auction-houses"] });
      setFormOpen(false);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to create auction house.");
    },
  });

  const { table } = useDataTable({
    data: auctionHouses,
    columns,
    pageCount: 1,
    shallow: true,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 20 },
      columnVisibility: { name: false },
    },
  });

  async function handleCreate(values: AuctionHouseFormValues) {
    await createMutation.mutateAsync(values);
  }

  return (
    <div className="flex flex-1 flex-col gap-2">
      <GlobalToolbar
        title="Auction Houses"
        description="Manage auction houses and their auction centres."
        actions={[
          {
            id: "create",
            label: "Create New",
            icon: Plus,
            variant: "default",
            onClick: () => setFormOpen(true),
          },
        ]}
      />
      <DataTable table={table} />
      <AuctionHouseFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        onSubmit={handleCreate}
      />
    </div>
  );
}
