import { createFileRoute } from "@tanstack/react-router";
import { AuctionCreatePage, loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/receipt/new")({
  loader: () => loadAuctionDocType("AuctionReceipt"),
  component: CreateAuctionDocument,
});

function CreateAuctionDocument() {
  const doctype = Route.useLoaderData();
  return (
    <AuctionCreatePage
      doctype={doctype}
      title="Auction Receipt"
      listPath="/dashboard/auction/receipt"
      method="auction.receipt.create"
    />
  );
}
