import { useCommandMenu } from '@/components/command-menu';
import { Icons } from '@/components/icons';
import { Button } from './ui/button';

export default function SearchInput() {
  const { toggle } = useCommandMenu();

  return (
    <Button
      variant='outline'
      aria-label='Search'
      className='h-7 w-7 shrink-0 justify-center rounded-md bg-background p-0 text-muted-foreground shadow-none md:w-40 md:justify-start md:px-2.5 lg:w-52'
      onClick={toggle}
    >
      <Icons.search className='size-3.5 shrink-0 md:mr-2' />
      <span className='sr-only md:not-sr-only'>Search...</span>
      <kbd className='pointer-events-none ml-auto hidden h-5 items-center gap-1 rounded border bg-muted px-1 font-mono text-[10px] font-medium opacity-100 select-none lg:flex'>
        <span>⌘</span>K
      </kbd>
    </Button>
  );
}
