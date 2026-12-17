import { useThemeConfig } from '@/components/themes/active-theme';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';

import { Icons } from '../icons';
import { Kbd } from '@/components/ui/kbd';
import { THEMES } from './theme.config';

export function ThemeSelector() {
  const { activeTheme, setActiveTheme } = useThemeConfig();

  return (
    <div className='flex items-center'>
      <Label htmlFor='theme-selector' className='sr-only'>
        Theme
      </Label>
      <Select value={activeTheme} onValueChange={(value) => setActiveTheme(value)}>
        <SelectTrigger
          id='theme-selector'
          className='h-8 w-[8.5rem] gap-1.5 border border-primary-foreground/25 bg-primary-foreground/10 px-2 text-primary-foreground shadow-none hover:bg-primary-foreground/15 focus-visible:ring-primary-foreground/50'
        >
          <Icons.palette className='size-3.5 shrink-0 text-primary-foreground/80' />
          <SelectValue placeholder='Theme' />
          <Kbd className='hidden lg:inline-flex'>T T</Kbd>
        </SelectTrigger>
        <SelectContent align='end'>
          {THEMES.length > 0 && (
            <SelectGroup>
              <SelectLabel>Color theme</SelectLabel>
              {THEMES.map((theme) => (
                <SelectItem key={theme.name} value={theme.value}>
                  {theme.name}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
        </SelectContent>
      </Select>
    </div>
  );
}
