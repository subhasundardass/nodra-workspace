import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { navGroups } from "@/config/nav-config";

type WorkspaceTab = {
  path: string;
  title: string;
};

type NavItem = {
  title: string;
  url?: string;
  items?: NavItem[];
};

function findPageTitle(pathname: string): string | undefined {
  const visit = (items: NavItem[]): string | undefined => {
    for (const item of items) {
      if (item.url === pathname) return item.title;
      if (item.items?.length) {
        const nested = visit(item.items);
        if (nested) return nested;
      }
    }
    return undefined;
  };

  for (const group of navGroups) {
    const title = visit(group.items as NavItem[]);
    if (title) return title;
  }

  return undefined;
}

function formatPageTitle(pathname: string): string {
  const segment = pathname.split("/").filter(Boolean).at(-1) ?? "Workspace";
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function WorkspaceTabs() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);

  useEffect(() => {
    if (!pathname.startsWith("/dashboard")) return;

    const title = findPageTitle(pathname) ?? formatPageTitle(pathname);
    setTabs((current) => {
      if (current.some((tab) => tab.path === pathname)) return current;
      return [...current, { path: pathname, title }];
    });
  }, [pathname]);

  function closeTab(path: string) {
    if (tabs.length <= 1) return;

    const index = tabs.findIndex((tab) => tab.path === path);
    const nextTabs = tabs.filter((tab) => tab.path !== path);
    setTabs(nextTabs);

    if (pathname === path) {
      const nextTab = nextTabs[Math.max(0, index - 1)] ?? nextTabs[0];
      if (nextTab) {
        void navigate({ to: nextTab.path as never });
      }
    }
  }

  return (
    <div
      className="flex h-[34px] shrink-0 items-stretch gap-0 overflow-x-auto border-b bg-muted/40 px-2"
      role="tablist"
      aria-label="Open workspace pages"
    >
      {tabs.map((tab) => {
        const active = tab.path === pathname;
        return (
          <div
            key={tab.path}
            className={`group flex h-full min-w-0 max-w-52 items-center border-r px-2 ${active ? "border-b-2 border-b-primary bg-background text-foreground" : "border-b-2 border-b-transparent text-muted-foreground hover:bg-background/70"}`}
            role="presentation"
          >
            <Link
              to={tab.path as never}
              role="tab"
              aria-selected={active}
              className="min-w-0 flex-1 truncate text-[12px] font-medium"
            >
              {tab.title}
            </Link>
            <button
              type="button"
              aria-label={`Close ${tab.title} tab`}
              title={`Close ${tab.title}`}
              disabled={tabs.length <= 1}
              onClick={() => closeTab(tab.path)}
              className="ml-1.5 grid size-5 shrink-0 place-items-center rounded-sm text-muted-foreground opacity-60 hover:bg-muted hover:text-foreground disabled:invisible group-hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
