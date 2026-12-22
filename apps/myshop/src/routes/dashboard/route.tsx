import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import CommandMenu from "@/components/command-menu";
import AppSidebar from "@/components/layout/app-sidebar";
import Header from "@/components/layout/header";
import WorkspaceTabs from "@/components/layout/workspace-tabs";
import AppFooter from "@/components/layout/app-footer";
import { InfobarProvider } from "@/components/ui/infobar";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { nodraCallMethod } from "nodra/client";

type AuthMeResult = {
  authenticated: boolean;
  user?: {
    email: string;
    fullName?: string;
    userType?: string;
    defaultFactory?: string | null;
    roles: string[];
  };
};

export const Route = createFileRoute("/dashboard")({
  beforeLoad: async ({ location }) => {
    let auth: AuthMeResult;

    try {
      auth = await checkDashboardAuth();
    } catch (error) {
      console.error("Dashboard authentication failed:", error);

      throw redirect({
        to: "/auth/sign-in",
        search: { redirect: location.href },
      });
    }

    if (!auth.authenticated) {
      throw redirect({
        to: "/auth/sign-in",
        search: { redirect: location.href },
      });
    }

    if (location.pathname === "/dashboard") {
      throw redirect({ to: "/dashboard/overview" });
    }

    return {
      authUser: auth.user,
    };
  },
  component: DashboardLayout,
});

const checkDashboardAuth = createServerFn({
  method: "GET",
}).handler(async () => {
  const headers = getRequestHeaders();
  const cookie = headers.get("cookie");

  if (!cookie) {
    return { authenticated: false } as AuthMeResult;
  }

  return nodraCallMethod<AuthMeResult>(
    "app.auth.me",
    {},
    {
      headers: { cookie },
    },
  );
});

function DashboardLayout() {
  return (
    <CommandMenu>
      <SidebarProvider>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:outline-none focus:ring-2 focus:ring-ring"
        >
          Skip to content
        </a>

        <AppSidebar />

        <SidebarInset
          id="main-content"
          tabIndex={-1}
          className="flex h-svh min-h-0 min-w-0 flex-col overflow-hidden"
        >
          <Header />
          <WorkspaceTabs />

          {/* <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto p-4 md:p-4"> */}
          <Outlet />
          {/* </div> */}
          {/* <InfobarProvider defaultOpen={false}>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <Outlet />
            </div>
          </InfobarProvider> */}

          <AppFooter />
        </SidebarInset>
      </SidebarProvider>
    </CommandMenu>
  );
}
