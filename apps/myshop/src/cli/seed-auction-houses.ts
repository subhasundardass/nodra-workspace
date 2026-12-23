import type { Pool } from "pg";

const auctionHouses = [
  {
    name: "Kolkata Tea Traders Association",
    centre: "Kolkata",
    city: "Kolkata",
    state: "West Bengal",
    website: "https://www.calcuttateatradersassociation.com/",
    active: true,
  },
  {
    name: "Siliguri Tea Auction Committee",
    centre: "Siliguri",
    city: "Siliguri",
    state: "West Bengal",
    website: "https://siliguriteaauction.com/",
    active: true,
  },
  {
    name: "North Bengal Tea Auction Committee",
    centre: "Jalpaiguri",
    city: "Jalpaiguri",
    state: "West Bengal",
    website: "",
    active: true,
  },
  {
    name: "Guwahati Tea Auction Committee",
    centre: "Guwahati",
    city: "Guwahati",
    state: "Assam",
    website: "https://assamteaxchange.com/",
    active: true,
  },
  {
    name: "Tea Trade Association of Cochin",
    centre: "Cochin",
    city: "Kochi",
    state: "Kerala",
    website: "",
    active: true,
  },
  {
    name: "Tea Trade Association of Coimbatore",
    centre: "Coimbatore",
    city: "Coimbatore",
    state: "Tamil Nadu",
    website: "",
    active: true,
  },
  {
    name: "Coonoor Tea Trade Association",
    centre: "Coonoor",
    city: "Coonoor",
    state: "Tamil Nadu",
    website: "http://www.ctta-nilgiris.com/",
    active: true,
  },
  {
    name: "Tea Serve",
    centre: "Coonoor",
    city: "Coonoor",
    state: "Tamil Nadu",
    website: "https://teaserve.in/",
    active: true,
  },
  {
    name: "Kangra Tea Planters Society",
    centre: "Amritsar",
    city: "Amritsar",
    state: "Punjab",
    website: "",
    active: false,
  },
] as const;

export async function seedAuctionHouses(pool: Pool): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (const house of auctionHouses) {
      await client.query(
        `
          INSERT INTO tab_auction_house (
            name,
            auction_house_name,
            auction_centre,
            city,
            state,
            website,
            is_active
          )
          VALUES ($1, $1, $2, $3, $4, $5, $6)
          ON CONFLICT (name) DO NOTHING
        `,
        [
          house.name,
          house.centre,
          house.city,
          house.state,
          house.website || null,
          house.active,
        ],
      );
    }

    await client.query("COMMIT");
    console.log(`Successfully seeded ${auctionHouses.length} Indian tea auction houses.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
