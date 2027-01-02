import { NavGroup } from "@/types";

/**
 * Navigation configuration
 *
 * Application: Tea Trading Management System
 * Framework: Nodra development tools
 *
 * Icons must match keys available in Icons.
 */
export const navGroups: NavGroup[] = [
  {
    label: "Application",
    items: [
      // Dashboard
      {
        title: "Dashboard",
        url: "/dashboard/overview",
        icon: "dashboard",
        isActive: false,
        shortcut: ["d", "d"],
        items: [],
      },

      // 1. Lot Management
      {
        title: "Lot Management",
        url: "#",
        icon: "product",
        isActive: false,
        items: [
          {
            title: "Lot Registration",
            url: "/dashboard/lot",
            icon: "product",
            isActive: false,
            items: [],
          },
        ],
      },

      // 2. Quality & Valuation
      {
        title: "Quality & Valuation",
        url: "#",
        icon: "flask",
        isActive: false,
        items: [
          {
            title: "Pending Test",
            url: "/dashboard/tea-testing/pending-test",
            icon: "clock",
            isActive: false,
            items: [],
          },
          {
            title: "Tea Testing",
            url: "/dashboard/tea-testing",
            icon: "flask",
            isActive: false,
            items: [],
          },
          {
            title: "Valuation",
            url: "/dashboard/tea-valuation",
            icon: "scale",
            isActive: false,
            items: [],
          },
        ],
      },

      // 3. Offers & Sales
      {
        title: "Offers & Sales",
        url: "#",
        icon: "kanban",
        isActive: false,
        items: [
          {
            title: "Offer Sheet",
            url: "/dashboard/offers",
            icon: "post",
            isActive: false,
            items: [],
          },
          {
            title: "Daily Offer Sheet",
            url: "/dashboard/reports/daily-offer-sheet",
            icon: "page",
            isActive: false,
            items: [],
          },
          {
            title: "Sale Book",
            url: "/dashboard/salebook",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Sale Entry (Batch)",
            url: "/dashboard/salebook/batch-sale",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Pending Sale",
            url: "/dashboard/salebook/pending-sale",
            icon: "clock",
            isActive: false,
            items: [],
          },
        ],
      },

      // 4. Dispatch Management
      {
        title: "Dispatch Management",
        url: "#",
        icon: "product",
        isActive: false,
        items: [
          {
            title: "Dispatch Book",
            url: "/dashboard/dispatch",
            icon: "page",
            isActive: false,
            items: [],
          },
          {
            title: "Pending Dispatch",
            url: "/dashboard/dispatch/pending-dispatch",
            icon: "clock",
            isActive: false,
            items: [],
          },
        ],
      },

      // 4.1. Invoice & Billing
      {
        title: "Invoice & Billing",
        url: "/dashboard/billing",
        icon: "kanban",
        isActive: false,
        items: [
          {
            title: "Sales Invoices",
            url: "/dashboard/billing/sales-invoice",
            icon: "post",
            isActive: false,
            items: [],
          },
          {
            title: "Pending Invoices",
            url: "/dashboard/billing/pending-invoices",
            icon: "clock",
            isActive: false,
            items: [],
          },
          {
            title: "Sales Returns",
            url: "/dashboard/billing/sales-returns",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Payment Receipts",
            url: "/dashboard/accounting/receipt-entry",
            icon: "product",
            isActive: false,
            items: [],
          },
        ],
      },

      // 4.2. Stock & Inventory
      {
        title: "Stock & Inventory",
        url: "#",
        icon: "package",
        isActive: false,
        items: [
          {
            title: "Stock Overview",
            url: "/dashboard/inventory/stock-overview",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Stock by Location",
            url: "/dashboard/inventory/stock-by-location",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Stock Transfer",
            url: "/dashboard/inventory/stock-transfer",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Stock Ledger",
            url: "/dashboard/inventory/stock-ledger",
            icon: "product",
            isActive: false,
            items: [],
          },
        ],
      },

      // 4.3. Auction
      {
        title: "Auction",
        url: "#",
        icon: "scale",
        isActive: false,
        items: [
          {
            title: "Auction Transfer",
            url: "/dashboard/auction/transfer",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Auction Receipt",
            url: "/dashboard/auction/receipt",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Auction Catalogue",
            url: "/dashboard/auction/catalogue",
            icon: "page",
            isActive: false,
            items: [],
          },
          {
            title: "Auction Results",
            url: "/dashboard/auction/results",
            icon: "page",
            isActive: false,
            items: [],
          },
          {
            title: "Buyer Allocation",
            url: "/dashboard/auction/allocations",
            icon: "user",
            isActive: false,
            items: [],
          },
          {
            title: "Auction Reports",
            url: "/dashboard/auction/reports",
            icon: "page",
            isActive: false,
            items: [],
          },
        ],
      },

      // 4.4. Accounts & Financials
      {
        title: "Accounts & Financials",
        url: "#",
        icon: "calculator",
        isActive: false,
        items: [
          {
            title: "Receivables",
            url: "#",
            items: [
              {
                title: "Buyer Payment Receive",
                url: "/dashboard/accounting/buyer-payment",
              },
              {
                title: "Buyer Outstanding",
                url: "/dashboard/accounting/buyer-outstanding",
              },
              {
                title: "Buyer Ledger",
                url: "/dashboard/accounting/buyer-ledger",
              },
            ],
          },
          {
            title: "Due Recovery",
            url: "#",
            items: [
              {
                title: "Recovery Dashboard",
                url: "/dashboard/accounting/due-recovery",
              },
              {
                title: "Recovery Follow-ups",
                url: "/dashboard/accounting/due-recovery/follow-ups",
              },
              {
                title: "Recovery Reports",
                url: "/dashboard/accounting/due-recovery/reports",
              },
            ],
          },
          {
            title: "Cash & Bank",
            url: "#",
            items: [
              {
                title: "Receipt Entry",
                url: "/dashboard/accounting/receipt-entry",
              },
            ],
          },
          {
            title: "Reports",
            url: "#",
            items: [
              {
                title: "Receivable Ageing",
                url: "/dashboard/reports/receivable-ageing",
              },
              {
                title: "Daily Collection",
                url: "/dashboard/reports/daily-collection",
              },
            ],
          },
        ],
      },

      // 5. Reports
      {
        title: "Reports",
        url: "#",
        icon: "page",
        isActive: false,
        items: [
          {
            title: "Lot Reports",
            url: "/dashboard/reports/lot",
            icon: "product",
            isActive: false,
          },
          {
            title: "Offer Reports",
            url: "/dashboard/reports/offer",
            icon: "product",
            isActive: false,
          },
          {
            title: "Sale Reports",
            url: "/dashboard/reports/sale",
            icon: "product",
            isActive: false,
          },
          {
            title: "Stock Reports",
            url: "/dashboard/reports/stock",
            icon: "product",
            isActive: false,
          },
          {
            title: "Dispatch",
            url: "#",
            icon: "product",
            isActive: false,
            items: [
              {
                title: "Dispatch Register",
                url: "/dashboard/reports/dispatch",
                icon: "page",
                isActive: false,
                items: [],
              },
            ],
          },
          {
            title: "Invoice",
            url: "#",
            icon: "product",
            isActive: false,
            items: [
              {
                title: "Invoice Register",
                url: "/dashboard/reports/invoice",
                icon: "page",
                isActive: false,
                items: [],
              },
            ],
          },
          {
            title: "Test & Valuation",
            url: "#",
            icon: "flask",
            isActive: false,
            items: [
              {
                title: "Daily Liquor Report",
                url: "/dashboard/reports/daily-liquor",
                icon: "page",
                isActive: false,
                items: [],
              },
            ],
          },
        ],
      },

      // 6. Masters
      {
        title: "Masters",
        url: "#",
        icon: "palette",
        isActive: false,
        items: [
          {
            title: "Buyer",
            url: "/dashboard/party",
            icon: "user",
            isActive: false,
            items: [],
          },
          {
            title: "Broker",
            url: "/dashboard/broker",
            icon: "user",
            isActive: false,
            items: [],
          },
          {
            title: "Transporter",
            url: "/dashboard/master/transporter",
            icon: "product",
            isActive: false,
            items: [],
          },
          {
            title: "Factories",
            url: "/dashboard/master/factories",
            icon: "workspace",
            isActive: false,
            items: [],
          },
          {
            title: "Tea Grades",
            url: "/dashboard/master/tea-grades",
            icon: "forms",
            isActive: false,
            items: [],
          },
          {
            title: "Brands",
            url: "/dashboard/master/brands",
            icon: "badgeCheck",
            isActive: false,
            items: [],
          },
          {
            title: "Auction Houses",
            url: "/dashboard/master/auction-houses",
            icon: "scale",
            isActive: false,
            items: [],
          },
          {
            title: "Warehouses",
            url: "/dashboard/master/warehouses",
            icon: "workspace",
            isActive: false,
            items: [],
          },
          {
            title: "Discount Table",
            url: "/dashboard/master/discount",
            icon: "workspace",
            isActive: false,
            items: [],
          },
        ],
      },

      // Users
      {
        title: "Users",
        url: "/dashboard/user",
        icon: "user",
        isActive: false,
        items: [],
      },

      // Settings
      {
        title: "Settings",
        url: "/dashboard/settings",
        icon: "settings",
        isActive: false,
        items: [],
      },
    ],
  },

  // Framework
  {
    label: "Framework",
    items: [
      {
        title: "DocTypes",
        url: "/dashboard/nodra/doctypes",
        icon: "forms",
        isActive: false,
        items: [],
      },
      {
        title: "Methods",
        url: "/dashboard/nodra/methods",
        icon: "kanban",
        isActive: false,
        items: [],
      },
    ],
  },
];
