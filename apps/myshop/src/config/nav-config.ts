import { NavGroup } from "@/types";

/**
 * Navigation configuration
 *
 * Application: Tea Trading Management System
 * Framework: Nodra development tools
 *
 * Pending development routes use "#".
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

      {
        title: "AI Assistant",
        url: "/dashboard/ai",
        icon: "dashboard",
        isActive: false,
        shortcut: ["a", "i"],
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

      // 4.3. Accounts & Financials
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
                url: "#",
              },
              {
                title: "Recovery Follow-ups",
                url: "#",
              },
              {
                title: "Recovery Reports",
                url: "#",
              },
            ],
          },
          // {
          //   title: "Payables",
          //   url: "#",
          //   items: [
          //     {
          //       title: "Supplier Payment",
          //       url: "/dashboard/supplier-payment",
          //     },
          //     {
          //       title: "Supplier Outstanding",
          //       url: "/dashboard/supplier-outstanding",
          //     },
          //     {
          //       title: "Supplier Ledger",
          //       url: "/dashboard/supplier-ledger",
          //     },
          //   ],
          // },
          // {
          //   title: "Broker Settlements",
          //   url: "#",
          //   items: [
          //     {
          //       title: "Broker Commission",
          //       url: "/dashboard/broker-commission",
          //     },
          //     // {
          //     //   title: "Broker Payment",
          //     //   url: "/dashboard/broker-payment",
          //     // },
          //     {
          //       title: "Broker Ledger",
          //       url: "/dashboard/broker-ledger",
          //     },
          //   ],
          // },
          // {
          //   title: "Debit & Credit Notes",
          //   url: "#",
          //   items: [
          //     {
          //       title: "Debit Note",
          //       url: "/dashboard/debit-note",
          //     },
          //     {
          //       title: "Credit Note",
          //       url: "/dashboard/credit-note",
          //     },
          //   ],
          // },
          {
            title: "Cash & Bank",
            url: "#",
            items: [
              // {
              //   title: "Payment Entry",
              //   url: "/dashboard/payment-entry",
              // },
              {
                title: "Receipt Entry",
                url: "/dashboard/accounting/receipt-entry",
              },
              // {
              //   title: "Bank Accounts",
              //   url: "/dashboard/bank-accounts",
              // },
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
              // {
              //   title: "Payable Ageing",
              //   url: "/dashboard/reports/payable-ageing",
              // },
              {
                title: "Daily Collection",
                url: "/dashboard/reports/daily-collection",
              },
              // {
              //   title: "Broker Commission Report",
              //   url: "/dashboard/reports/broker-commission",
              // },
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
          // Lot Reports
          {
            title: "Lot Reports",
            url: "/dashboard/reports/lot",
            icon: "product",
            isActive: false,
          },
          // Offer Reports
          {
            title: "Offer Reports",
            url: "/dashboard/reports/offer",
            icon: "product",
            isActive: false,
          },
          // Sales Reports
          {
            title: "Sale Reports",
            url: "/dashboard/reports/sale",
            icon: "product",
            isActive: false,
          },
          // Stock Reports
          {
            title: "Stock Reports",
            url: "/dashboard/reports/stock",
            icon: "product",
            isActive: false,
          },
          // Invoice Reports
          {
            title: "Invoice Reports",
            url: "/dashboard/reports/invoice",
            icon: "product",
            isActive: false,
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
