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
    <header className="sticky top-0 z-20 grid h-11 w-full shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b-2 border-primary/70 bg-primary px-2 text-primary-foreground shadow-sm sm:px-3">
      <div className="flex min-w-0 items-center gap-2 overflow-hidden">
        <SidebarTrigger className="size-8 shrink-0 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground" />
        <Separator orientation="vertical" className="h-5 shrink-0 bg-primary-foreground/30" />
        <div className="min-w-0 flex-1 overflow-hidden text-primary-foreground [&_a]:text-primary-foreground/75 [&_a:hover]:text-primary-foreground [&_[data-slot=breadcrumb-page]]:text-primary-foreground [&_svg]:text-primary-foreground/70">
          <Breadcrumbs />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <SearchInput />
        <div className="hidden md:block">
          <ThemeSelector />
        </div>
        <ThemeModeToggle />
        {user ? <UserNav user={user} /> : <div className="size-8" />}
      </div>
    </header>
  );
}
