import { createFileRoute } from "@tanstack/react-router";
import {
  AuctionCreatePage,
  loadAuctionDocType,
} from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/allocations/new")({
  loader: () => loadAuctionDocType("BuyerAllocation"),
  component: CreateAuctionDocument,
});

function CreateAuctionDocument() {
  const doctype = Route.useLoaderData();
  return (
    <AuctionCreatePage
      doctype={doctype}
      title="Buyer Allocation"
      listPath="/dashboard/auction/allocations"
      method="auction.allocation.create"
    />
  );
}
