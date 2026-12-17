import type { ComponentType, ReactNode } from "react";
import type { LucideProps } from "lucide-react";
import { ArrowLeft } from "lucide-react";
import WorkflowActions from "./workflow-actions";
import type { WorkflowTransition } from "./toolbar-types";

import { Button } from "@/components/ui/button";

type ToolbarIcon = ComponentType<LucideProps>;

export type GlobalToolbarAction = {
  id: string;
  label: string;
  icon?: ToolbarIcon;
  variant?:
    "default" | "destructive" | "outline" | "secondary" | "ghost" | "link";
  disabled?: boolean;
  hidden?: boolean;

  onClick: () => void;
};

export type GlobalToolbarProps = {
  title: string;
  description?: string;
  documentStatus?: string;
  actions?: GlobalToolbarAction[];
  transitions?: WorkflowTransition[];
  onBack?: () => void;
  toolbarContent?: ReactNode;
};

export function GlobalToolbar({
  title,
  description,
  documentStatus,
  actions = [],
  transitions = [],
  onBack,
  toolbarContent,
}: GlobalToolbarProps) {
  const visibleActions = actions.filter((action) => !action.hidden);

  return (
    <header className="grid w-full min-w-0 grid-cols-1 gap-3 border-none bg-transparent pb-2 xl:grid-cols-[minmax(12rem,0.28fr)_minmax(0,1fr)] xl:items-center">
      {/* Page title */}
      <div className="flex min-w-0 items-start gap-3">
        {onBack && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onBack}
            aria-label="Go back"
            className="mt-0.5 shrink-0"
          >
            <ArrowLeft className="size-4" />
          </Button>
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 break-words text-lg font-semibold tracking-tight sm:text-xl">
              {title}
            </h1>

            {documentStatus && (
              <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {documentStatus}
              </span>
            )}
          </div>

          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>
      </div>

      {/* Page controls */}
      <div className="flex min-w-0 flex-wrap items-center justify-start gap-2 xl:justify-end">
        {toolbarContent && (
          <div className="w-full min-w-0 xl:flex-1">
            {toolbarContent}
          </div>
        )}

        {visibleActions.map((action) => {
          const Icon = action.icon;

          return (
            <Button
              key={action.id}
              type="button"
              size="sm"
              variant={action.variant ?? "outline"}
              className="shrink-0"
              disabled={action.disabled}
              onClick={action.onClick}
            >
              {Icon && <Icon className="mr-2 size-4" />}
              {action.label}
            </Button>
          );
        })}

        {transitions.length > 0 && (
          <WorkflowActions transitions={transitions} />
        )}
      </div>
    </header>
  );
}

export default GlobalToolbar;
