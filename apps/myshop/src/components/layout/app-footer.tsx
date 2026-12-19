import { useEffect, useState } from "react";

const APP_VERSION = "0.1.0";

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
    <footer className="relative z-10 flex h-7 min-h-7 w-full shrink-0 items-center justify-between border-t border-border bg-background px-2 text-[10px] text-muted-foreground sm:px-3 sm:text-[11px]">
      <span className="shrink-0 font-semibold tracking-wide text-foreground">
        NODRA-WORKSPACE
      </span>

      <div className="flex h-full min-w-0 shrink-0 items-center">
        <span className="border-l border-border py-0.5 pl-2 tabular-nums sm:pl-3">
          Version {APP_VERSION}
        </span>
        <time
          className="ml-2 border-l border-border py-0.5 pl-2 text-right font-medium tabular-nums sm:ml-3 sm:pl-3"
          dateTime={dateTime}
          aria-label="Current local date and time"
        >
          {localDateTime}
        </time>
      </div>
    </footer>
  );
}
