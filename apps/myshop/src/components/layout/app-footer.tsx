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
    <footer className="fixed inset-x-0 bottom-0 z-40 flex h-7 min-h-7 items-center justify-between border-t border-border bg-background px-3 text-[11px] text-muted-foreground">
      <span className="shrink-0 font-semibold tracking-wide text-foreground">
        NODRA-WORKSPACE
      </span>

      <div className="flex h-full shrink-0 items-center">
        <span className="border-l border-border py-0.5 pl-3 tabular-nums">
          Version {APP_VERSION}
        </span>
        <time
          className="ml-3 border-l border-border py-0.5 pl-3 text-right font-medium tabular-nums"
          dateTime={dateTime}
          aria-label="Current local date and time"
        >
          {localDateTime}
        </time>
      </div>
    </footer>
  );
}
