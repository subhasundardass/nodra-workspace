import { SidebarTrigger } from "../ui/sidebar";
import { Separator } from "../ui/separator";
import { Breadcrumbs } from "../breadcrumbs";
import SearchInput from "../search-input";
import { ThemeSelector } from "../themes/theme-selector";
import { ThemeModeToggle } from "../themes/theme-mode-toggle";
import { useQuery } from "@tanstack/react-query";
import { UserNav } from "./user-nav";
import { getCurrentUser } from "@/lib/auth-current-user";

export default function Header() {
  const { data: user } = useQuery({
    queryKey: ["currentUser"],
    queryFn: () => getCurrentUser(),
    staleTime: 5 * 60_000,
  });

  return (
    <header className="sticky top-0 z-20 flex h-9 shrink-0 items-center justify-between gap-1.5 border-b bg-background px-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        <SidebarTrigger className="-ml-1 size-6" />
        <Separator orientation="vertical" className="mr-1 h-4" />
        <div className="min-w-0 truncate">
          <Breadcrumbs />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <div className="hidden md:flex">
          <SearchInput />
        </div>
        <ThemeModeToggle />
        <div className="hidden sm:block">
          <ThemeSelector />
        </div>
        {user ? <UserNav user={user} /> : <div className="h-7 w-7" />}
      </div>
    </header>
  );
}
