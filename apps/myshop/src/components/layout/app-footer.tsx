import { useEffect, useState } from "react";

export default function AppFooter() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const updateTime = () => setNow(new Date());
    updateTime();

    const intervalId = window.setInterval(updateTime, 1_000);
    return () => window.clearInterval(intervalId);
  }, []);

  const dateTime = now?.toISOString();
  const localDateTime = now
    ? now.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "medium",
        hourCycle: "h23",
      })
    : "—";

  return (
    <footer className="flex h-8 min-h-8 shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/70 px-3 text-[11px] text-muted-foreground">
      <span className="shrink-0 font-semibold tracking-wide">NODRA WORKSPACE</span>

      <span className="hidden items-center gap-2 sm:flex">
        <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
        Tea ERP
      </span>

      <time
        className="shrink-0 text-right font-medium tabular-nums"
        dateTime={dateTime}
        aria-label="Current local date and time"
      >
        {localDateTime}
      </time>
    </footer>
  );
}
