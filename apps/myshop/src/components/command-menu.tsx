import * as React from 'react';
import { ChevronLeft, ChevronRight, CornerDownLeft } from 'lucide-react';
import { useRouter } from '@tanstack/react-router';
import { useHotkey, useHotkeySequence, type HotkeySequence } from '@tanstack/react-hotkeys';
import { useTheme } from 'next-themes';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut
} from '@/components/ui/command';
import { navGroups } from '@/config/nav-config';
import { useFilteredNavGroups } from '@/hooks/use-nav';
import { useThemeConfig } from '@/components/themes/active-theme';
import { THEMES } from '@/components/themes/theme.config';
import { Icons } from '@/components/icons';
import type { NavGroup, NavItem } from '@/types';

type CommandMenuContextValue = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggle: () => void;
};

type NavigationResult = {
  id: string;
  item: NavItem;
  groupLabel: string;
  path: NavItem[];
};

const CommandMenuContext = React.createContext<CommandMenuContextValue | null>(null);

export function useCommandMenu() {
  const context = React.useContext(CommandMenuContext);
  if (!context) throw new Error('useCommandMenu must be used within <CommandMenu>');
  return context;
}

function SequenceHotkey({
  sequence,
  onTrigger
}: {
  sequence: HotkeySequence;
  onTrigger: () => void;
}) {
  useHotkeySequence(sequence, onTrigger);
  return null;
}

const RESERVED_SEQUENCES = new Set(['t,t', 'd,d']);
const isReserved = (shortcut?: string[]) =>
  !!shortcut?.length && RESERVED_SEQUENCES.has(shortcut.join(','));

function flattenNavigation(groups: NavGroup[]): NavigationResult[] {
  const results: NavigationResult[] = [];

  const visit = (items: NavItem[], groupLabel: string, parents: NavItem[]) => {
    for (const item of items) {
      const path = [...parents, item];
      if (item.url !== '#' || item.items?.length) {
        results.push({
          id: path.map((part) => part.title).join('/'),
          item,
          groupLabel,
          path
        });
      }
      if (item.items?.length) visit(item.items, groupLabel, path);
    }
  };

  for (const group of groups) visit(group.items, group.label, []);
  return results;
}

export default function CommandMenu({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [stack, setStack] = React.useState<{ item: NavItem; groupLabel: string }[]>([]);

  const toggle = React.useCallback(() => setOpen((previous) => !previous), []);
  const { theme, setTheme } = useTheme();
  const { activeTheme, setActiveTheme } = useThemeConfig();

  const cycleTheme = React.useCallback(() => {
    const index = THEMES.findIndex((item) => item.value === activeTheme);
    const nextTheme = THEMES[(index + 1) % THEMES.length] ?? THEMES[0];
    if (nextTheme) setActiveTheme(nextTheme.value);
  }, [activeTheme, setActiveTheme]);

  const toggleDarkLight = React.useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  }, [theme, setTheme]);

  useHotkey('Mod+K', toggle);
  useHotkeySequence(['T', 'T'], cycleTheme);
  useHotkeySequence(['D', 'D'], toggleDarkLight);

  const filteredGroups = useFilteredNavGroups(navGroups);
  const allNavigation = React.useMemo(
    () => flattenNavigation(filteredGroups),
    [filteredGroups]
  );

  const navigateTo = React.useCallback((url: string) => {
    setOpen(false);
    setSearch('');
    setStack([]);
    router.history.push(url);
  }, [router]);

  const openItem = React.useCallback((
    item: NavItem,
    groupLabel: string,
    path: NavItem[]
  ) => {
    if (item.items?.length) {
      setStack(path.map((part) => ({ item: part, groupLabel })));
      setSearch('');
    } else if (item.url && item.url !== '#') {
      navigateTo(item.url);
    }
  }, [navigateTo]);

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearch('');
      setStack([]);
    }
  }, []);

  const goBack = React.useCallback(() => {
    setStack((current) => current.slice(0, -1));
    setSearch('');
  }, []);

  const handleKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();

    if (search) {
      setSearch('');
    } else if (stack.length > 1) {
      goBack();
    } else {
      handleOpenChange(false);
    }
  }, [goBack, handleOpenChange, search, stack.length]);

  const currentItems = stack.at(-1)?.item.items ?? null;
  const currentGroup = stack.at(-1)?.groupLabel;

  const navSequences = React.useMemo(
    () => allNavigation.filter((result) =>
      !!result.item.shortcut?.length && !isReserved(result.item.shortcut)
    ),
    [allNavigation]
  );

  const value = React.useMemo<CommandMenuContextValue>(
    () => ({ open, setOpen, toggle }),
    [open, toggle]
  );

  const renderItem = (item: NavItem, groupLabel: string, path: NavItem[]) => {
    const Icon = item.icon ? Icons[item.icon] : null;
    const hasChildren = !!item.items?.length;

    return (
      <CommandItem
        key={path.map((part) => part.title).join('/')}
        value={path.map((part) => part.title).join(' ')}
        onSelect={() => openItem(item, groupLabel, path)}
        className="gap-3"
      >
        {Icon ? <Icon className="size-4 shrink-0" /> : <span className="size-4" />}
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
        {hasChildren ? (
          <ChevronRight className="size-4 text-muted-foreground" />
        ) : item.shortcut?.length && !isReserved(item.shortcut) ? (
          <CommandShortcut>{item.shortcut.join('').toUpperCase()}</CommandShortcut>
        ) : (
          <CornerDownLeft className="size-3.5 text-muted-foreground" />
        )}
      </CommandItem>
    );
  };

  return (
    <CommandMenuContext.Provider value={value}>
      {children}

      {navSequences.map((result) => (
        <SequenceHotkey
          key={result.id}
          sequence={result.item.shortcut!.map((key) => key.toUpperCase()) as HotkeySequence}
          onTrigger={() => navigateTo(result.item.url)}
        />
      ))}

      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Navigation"
        description="Browse menus or search for any page"
        className="sm:max-w-xl"
      >
        <div onKeyDown={handleKeyDown}>
          <div className="flex h-11 items-center gap-2 border-b px-3">
            {stack.length > 0 && (
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              >
                <ChevronLeft className="size-4" />
              </button>
            )}
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder="Search pages and menus..."
              className="h-11"
            />
          </div>

          {stack.length > 0 && (
            <div className="flex min-w-0 items-center gap-1 border-b px-3 py-2 text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => { setStack([]); setSearch(''); }}
                className="shrink-0 hover:text-foreground"
              >
                {stack[0]?.groupLabel}
              </button>
              {stack.map((part, index) => (
                <React.Fragment key={part.item.title}>
                  <ChevronRight className="size-3 shrink-0" />
                  <button
                    type="button"
                    onClick={() => { setStack((current) => current.slice(0, index + 1)); setSearch(''); }}
                    className={index === stack.length - 1 ? 'truncate text-foreground' : 'truncate hover:text-foreground'}
                  >
                    {part.item.title}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}

          <CommandList className="max-h-[min(420px,60vh)] p-1">
            <CommandEmpty>No pages or menus found.</CommandEmpty>

            {search.trim() ? (
              filteredGroups.map((group) => {
                const results = allNavigation.filter((result) =>
                  result.groupLabel === group.label &&
                  result.path.map((part) => part.title).join(' ').toLowerCase().includes(search.toLowerCase())
                );
                if (!results.length) return null;
                return (
                  <CommandGroup key={group.label} heading={group.label}>
                    {results.map((result) =>
                      renderItem(result.item, result.groupLabel, result.path)
                    )}
                  </CommandGroup>
                );
              })
            ) : currentItems ? (
              <CommandGroup heading={currentGroup}>
                {currentItems.map((item) =>
                  renderItem(item, currentGroup ?? '', [...stack.map((part) => part.item), item])
                )}
              </CommandGroup>
            ) : (
              <>
                {filteredGroups.map((group) => (
                  <CommandGroup key={group.label} heading={group.label}>
                    {group.items.map((item) => renderItem(item, group.label, [item]))}
                  </CommandGroup>
                ))}
                <CommandGroup heading="Theme">
                  <CommandItem value="Switch Theme" onSelect={() => { setOpen(false); cycleTheme(); }}>
                    <span>Switch Theme</span><CommandShortcut>TT</CommandShortcut>
                  </CommandItem>
                  <CommandItem value="Toggle Dark Light Mode" onSelect={() => { setOpen(false); toggleDarkLight(); }}>
                    <span>Toggle Dark/Light Mode</span><CommandShortcut>DD</CommandShortcut>
                  </CommandItem>
                  <CommandItem value="Set Light Theme" onSelect={() => { setOpen(false); setTheme('light'); }}>
                    Set Light Theme
                  </CommandItem>
                  <CommandItem value="Set Dark Theme" onSelect={() => { setOpen(false); setTheme('dark'); }}>
                    Set Dark Theme
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>

          <div className="flex items-center justify-between border-t px-3 py-2 text-[11px] text-muted-foreground">
            <span>{search ? 'Search all navigation' : stack.length ? 'Menu navigation' : 'Browse navigation'}</span>
            <span className="flex items-center gap-3">
              <span><kbd className="rounded border px-1">↑</kbd> <kbd className="rounded border px-1">↓</kbd> Navigate</span>
              <span><kbd className="rounded border px-1">↵</kbd> Open</span>
              <span><kbd className="rounded border px-1">esc</kbd> Back</span>
            </span>
          </div>
        </div>
      </CommandDialog>
    </CommandMenuContext.Provider>
  );
}
