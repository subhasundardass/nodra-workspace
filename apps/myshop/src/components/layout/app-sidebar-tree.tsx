import * as React from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ChevronRight, FileText, Folder, FolderOpen } from "lucide-react";

import { Icons } from "../icons";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export type SidebarTreeItem = {
  title: string;
  url?: string;
  icon?: string;
  isActive?: boolean;
  items?: SidebarTreeItem[];
};

type AppSidebarTreeProps = {
  items: SidebarTreeItem[];
};

function hasActiveRoute(item: SidebarTreeItem, pathname: string): boolean {
  if (item.url && item.url !== "#" && pathname === item.url) {
    return true;
  }

  return item.items?.some((child) => hasActiveRoute(child, pathname)) ?? false;
}

function MenuTooltip({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>

      <TooltipContent side="right" className="max-w-xs">
        {title}
      </TooltipContent>
    </Tooltip>
  );
}

function TreeNode({
  item,
  pathname,
  level = 0,
  collapsed = false,
}: {
  item: SidebarTreeItem;
  pathname: string;
  level?: number;
  collapsed?: boolean;
}) {
  const hasChildren = Boolean(item.items?.length);
  const isActive = item.url === pathname;
  const activeBranch = hasActiveRoute(item, pathname);

  const [open, setOpen] = React.useState(
    Boolean(item.isActive || activeBranch),
  );

  React.useEffect(() => {
    if (activeBranch) {
      setOpen(true);
    }
  }, [activeBranch]);

  const Icon = item.icon ? Icons[item.icon as keyof typeof Icons] : undefined;

  // Root-level item
  if (level === 0) {
    // Root item without children
    if (!hasChildren) {
      return (
        <SidebarMenuItem>
          <SidebarMenuButton
            asChild
            tooltip={item.title}
            isActive={isActive}
            className="h-8 min-h-8 gap-2 px-2 text-[14px]! font-medium hover:bg-sidebar-accent/70 [&>svg]:text-primary [&>svg]:stroke-[2.25]"
          >
            <Link to={(item.url || "#") as any}>
              {Icon && <Icon />}
              <span>{item.title}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      );
    }

    // Collapsed sidebar: show submenu in dropdown
    if (collapsed) {
      return (
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={activeBranch}
                className="[&>svg]:text-primary [&>svg]:stroke-[2.25]"
              >
                {Icon && <Icon />}
                <span>{item.title}</span>
                <ChevronRight className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>

            <DropdownMenuContent
              side="right"
              align="start"
              sideOffset={8}
              className="max-h-[80vh] min-w-56 overflow-y-auto"
            >
              <div className="space-y-1 p-1">
                <div className="px-2 py-1.0 text-sm font-semibold">
                  {item.title}
                </div>

                {item.items?.map((child) => (
                  <TreeNode
                    key={child.title}
                    item={child}
                    pathname={pathname}
                    level={1}
                  />
                ))}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      );
    }

    // Expanded sidebar: normal tree
    return (
      <SidebarMenuItem>
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger asChild>
            <SidebarMenuButton
              tooltip={item.title}
              isActive={activeBranch}
              className="h-8 min-h-8 group/tree px-2 !text-[14px] font-medium bg-sidebar-accent/40 hover:bg-sidebar-accent/70 [&>svg]:text-primary [&>svg]:stroke-[2.25]"
            >
              {Icon && <Icon />}
              <span>{item.title}</span>

              <ChevronRight className="ml-auto size-4 transition-transform duration-200 group-data-[state=open]/tree:rotate-90" />
            </SidebarMenuButton>
          </CollapsibleTrigger>

          <CollapsibleContent>
            <div className="relative ml-4 mt-1.5 space-y-1.5 border-l pl-3">
              {item.items?.map((child) => (
                <TreeNode
                  key={child.title}
                  item={child}
                  pathname={pathname}
                  level={level + 1}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </SidebarMenuItem>
    );
  }

  // Nested folder
  if (hasChildren) {
    return (
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className={[
              "group/tree flex min-h-8 h-8 w-full items-center gap-2 rounded-md px-2 text-left !text-[14px] font-medium text-sidebar-foreground/90 bg-sidebar-accent/30 hover:bg-sidebar-accent/70 [&>svg]:text-primary [&>svg]:stroke-[2.25]",
              // "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              activeBranch ? "font-medium _text-sidebar-accent-foreground" : "",
            ].join(" ")}
          >
            {open ? (
              <FolderOpen className="size-4 shrink-0" />
            ) : (
              <Folder className="size-4 shrink-0" />
            )}

            <span className="min-w-0 flex-1 truncate">{item.title}</span>

            <ChevronRight className="size-3 shrink-0 transition-transform duration-200 group-data-[state=open]/tree:rotate-90" />
          </button>
        </CollapsibleTrigger>

        <CollapsibleContent>
          <div className="relative ml-3 mt-1.5 space-y-1.5 border-l pl-3">
            {item.items?.map((child) => (
              <TreeNode
                key={child.title}
                item={child}
                pathname={pathname}
                level={level + 1}
              />
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    );
  }

  // Nested page
  return (
    // <Link
    //   to={(item.url || "#") as any}
    //   aria-label={item.title}
    //   className={[
    //     "flex min-h-8 w-full items-center gap-2 rounded-md px-2 text-sm transition-colors",
    //     // "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    //     isActive
    //       ? "bg-sidebar-accent font-medium _text-sidebar-accent-foreground"
    //       : "",
    //   ].join(" ")}
    // >
    //   {/* <FileText className="size-3.5 shrink-0" /> */}
    //   <span className="min-w-0 flex-1 truncate">{item.title}</span>
    // </Link>
    <MenuTooltip title={item.title}>
      <Link
        to={(item.url || "#") as any}
        aria-label={item.title}
        className={[
          "flex min-h-8 h-8 w-full items-center gap-2 rounded-md px-2 !text-[14px] font-medium transition-colors",
          "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
          isActive
            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
            : "",
        ].join(" ")}
      >
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
      </Link>
    </MenuTooltip>
  );
}

export default function AppSidebarTree({ items }: AppSidebarTreeProps) {
  const { pathname } = useLocation();
  const { state } = useSidebar();

  const collapsed = state === "collapsed";

  return (
    <SidebarMenu className="gap-1.5">
      {items.map((item) => (
        <TreeNode
          key={item.title}
          item={item}
          pathname={pathname}
          collapsed={collapsed}
        />
      ))}
    </SidebarMenu>
  );
}
