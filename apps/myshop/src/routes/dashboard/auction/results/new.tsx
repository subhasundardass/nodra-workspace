import { createFileRoute } from "@tanstack/react-router";
import { AuctionCreatePage, loadAuctionDocType } from "@/features/auction/auction-pages";

export const Route = createFileRoute("/dashboard/auction/results/new")({
  loader: () => loadAuctionDocType("AuctionResult"),
  component: CreateAuctionDocument,
});

function CreateAuctionDocument() {
  const doctype = Route.useLoaderData();
  return (
    <AuctionCreatePage
      doctype={doctype}
      title="Auction Result"
      listPath="/dashboard/auction/results"
      method="auction.result.create"
    />
  );
}
