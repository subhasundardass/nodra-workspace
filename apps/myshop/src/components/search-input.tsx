import { useCommandMenu } from "@/components/command-menu";
import { Icons } from "@/components/icons";
import { Button } from "./ui/button";

export default function SearchInput() {
  const { toggle } = useCommandMenu();

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Search (Ctrl+K)"
      title="Search (Ctrl+K)"
      className="size-7 shrink-0 rounded-md border border-input bg-background p-0 text-foreground shadow-none hover:bg-accent hover:text-accent-foreground"
      onClick={toggle}
    >
      <Icons.search className="size-3.5" />
    </Button>
  );
}
