import PageContainer from "@/components/layout/page-container";
import AuctionHouseList from "@/features/master/auction-house";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/dashboard/master/auction-houses")({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <PageContainer>
      <AuctionHouseList />
    </PageContainer>
  );
}
