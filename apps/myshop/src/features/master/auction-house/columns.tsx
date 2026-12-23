import type { ColumnDef } from "@tanstack/react-table";

export interface AuctionHouse {
  name: string;
  auction_house_name: string;
  auction_centre: string;
  city: string;
  state: string;
  website?: string | null;
  is_active: boolean;
}

export function createColumns(): ColumnDef<AuctionHouse>[] {
  return [
    {
      accessorKey: "auction_house_name",
      header: "Auction House",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.auction_house_name}</span>
      ),
    },
    {
      accessorKey: "auction_centre",
      header: "Auction Centre",
    },
    {
      accessorKey: "city",
      header: "City",
    },
    {
      accessorKey: "state",
      header: "State",
    },
    {
      accessorKey: "website",
      header: "Website",
      cell: ({ row }) => (
        <span className="text-muted-foreground">{row.original.website || "—"}</span>
      ),
    },
    {
      accessorKey: "is_active",
      header: () => <div className="text-right">Status</div>,
      cell: ({ row }) => {
        const isActive = row.original.is_active;
        return (
          <div className="flex justify-end">
            <span
              className={
                isActive
                  ? "inline-flex rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700"
                  : "inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
              }
            >
              {isActive ? "Active" : "Inactive"}
            </span>
          </div>
        );
      },
    },
  ];
}
