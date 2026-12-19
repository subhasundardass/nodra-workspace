import * as React from "react";

import { Link } from "@tanstack/react-router";

import { navGroups } from "@/config/nav-config";
import { useFilteredNavGroups } from "@/hooks/use-nav";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

import { callMethod } from "@/lib/call-method";
import { getQueryClient } from "@/lib/query-client";

import { Icons } from "../icons";
import AppSidebarTree from "./app-sidebar-tree";

import { Leaf } from "lucide-react";
import { cn } from "@/lib/utils";

function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        "relative flex min-h-0 min-w-0 w-full flex-1 flex-col bg-background",
        "overflow-y-auto",
        "md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2",
        className,
      )}
      {...props}
    />
  );
}

export default function AppSidebar() {
  const filteredGroups = useFilteredNavGroups(navGroups);

  return (
    <Sidebar variant="sidebar" collapsible="icon">
      {/* Header */}
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="h-9 px-2" asChild>
              <Link to="/dashboard/overview" aria-label="Dashboard">
                <div className="bg-primary text-primary-foreground flex aspect-square size-8 shrink-0 items-center justify-center rounded-md">
                  <Leaf className="size-4" />
                </div>

                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">TeaFlow</span>

                  <span className="text-muted-foreground truncate text-xs">
                    Version 1.0.0
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      {/* Navigation Tree */}
      <SidebarContent className="overflow-x-hidden gap-2">
        {filteredGroups.map((group) => (
          <SidebarGroup
            key={group.label || "ungrouped"}
            className="gap-1 px-2 py-1.5"
          >
            {group.label && (
              <SidebarGroupLabel className="h-6! text-[12px]! font-semibold! mb-1 rounded-md bg-sidebar-accent/60 px-2 text-sidebar-accent-foreground">
                {group.label}
              </SidebarGroupLabel>
            )}

            <AppSidebarTree items={group.items} />
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="h-9 px-2 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <div className="bg-muted flex aspect-square size-8 shrink-0 items-center justify-center rounded-full">
                    <Icons.account className="size-4" />
                  </div>

                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">User</span>

                    <span className="text-muted-foreground truncate text-xs">
                      user@example.com
                    </span>
                  </div>

                  <Icons.chevronsDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuItem
                  onClick={async () => {
                    try {
                      await callMethod("auth.logout");
                    } catch (error) {
                      console.error("Logout failed:", error);
                    } finally {
                      getQueryClient().clear();
                      window.location.href = "/auth/sign-in";
                    }
                  }}
                >
                  <Icons.logout className="mr-2 size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
