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
          size='sm'
          className='h-7 data-[size=sm]:h-7 w-[8.5rem] gap-1.5 border border-input bg-background px-2 text-foreground shadow-none hover:bg-accent focus-visible:ring-ring'
        >
          <Icons.palette className='size-3.5 shrink-0 text-muted-foreground' />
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
