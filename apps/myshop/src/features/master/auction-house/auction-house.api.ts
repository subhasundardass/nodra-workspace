import { queryOptions } from "@tanstack/react-query";

import { getQueryClient } from "@/lib/query-client";
import { callMethod } from "@/lib/call-method";

import type { AuctionHouse } from "./columns";
import type { AuctionHouseFormValues } from "./form";

export const auctionHousesQueryOptions = () =>
  queryOptions({
    queryKey: ["auction-houses"],
    queryFn: async (): Promise<AuctionHouse[]> => {
      const response = await callMethod<{
        documents: AuctionHouse[];
        limit: number;
        offset: number;
      }>("document.list", {
        doctype: "AuctionHouse",
        limit: 500,
        offset: 0,
      });

      return response.documents ?? [];
    },
  });

export async function createAuctionHouse(values: AuctionHouseFormValues) {
  const result = await callMethod("document.create", {
    doctype: "AuctionHouse",
    doc: values,
  });

  await getQueryClient().invalidateQueries({
    queryKey: ["auction-houses"],
  });

  return result;
}
