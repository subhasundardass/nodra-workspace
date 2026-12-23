import * as React from "react";
import { useForm } from "@tanstack/react-form";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

export interface AuctionHouseFormValues {
  auction_house_name: string;
  auction_centre: string;
  city: string;
  state: string;
  website: string;
  is_active: boolean;
}

interface AuctionHouseFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: AuctionHouseFormValues) => Promise<void>;
}

const defaultValues: AuctionHouseFormValues = {
  auction_house_name: "",
  auction_centre: "",
  city: "",
  state: "",
  website: "",
  is_active: true,
};

export default function AuctionHouseFormSheet({
  open,
  onOpenChange,
  onSubmit,
}: AuctionHouseFormSheetProps) {
  const [submitting, setSubmitting] = React.useState(false);

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      setSubmitting(true);
      try {
        await onSubmit(value);
        form.reset();
      } finally {
        setSubmitting(false);
      }
    },
  });

  React.useEffect(() => {
    if (!open) form.reset();
  }, [open, form]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto p-6 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Create Auction House</SheetTitle>
          <SheetDescription>
            Add an auction house and its auction centre details.
          </SheetDescription>
        </SheetHeader>

        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="auction_house_name"
            validators={{
              onChange: ({ value }) =>
                value.trim() ? undefined : "Auction house name is required",
            }}
          >
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Auction House *</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter auction house name"
                  required
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-sm text-destructive">
                    {field.state.meta.errors.join(", ")}
                  </p>
                )}
              </div>
            )}
          </form.Field>

          <form.Field
            name="auction_centre"
            validators={{
              onChange: ({ value }) =>
                value.trim() ? undefined : "Auction centre is required",
            }}
          >
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Auction Centre *</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter auction centre"
                  required
                />
                {field.state.meta.errors.length > 0 && (
                  <p className="text-sm text-destructive">
                    {field.state.meta.errors.join(", ")}
                  </p>
                )}
              </div>
            )}
          </form.Field>

          <form.Field name="city">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>City *</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter city"
                  required
                />
              </div>
            )}
          </form.Field>

          <form.Field name="state">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>State *</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Enter state"
                  required
                />
              </div>
            )}
          </form.Field>

          <form.Field name="website">
            {(field) => (
              <div className="space-y-2">
                <Label htmlFor={field.name}>Website</Label>
                <Input
                  id={field.name}
                  name={field.name}
                  type="url"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="https://example.com"
                />
              </div>
            )}
          </form.Field>

          <form.Field name="is_active">
            {(field) => (
              <div className="flex items-center gap-3">
                <Checkbox
                  id={field.name}
                  checked={field.state.value}
                  onCheckedChange={(checked) =>
                    field.handleChange(checked === true)
                  }
                />
                <Label htmlFor={field.name} className="cursor-pointer">
                  Is Active
                </Label>
              </div>
            )}
          </form.Field>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Auction House"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
