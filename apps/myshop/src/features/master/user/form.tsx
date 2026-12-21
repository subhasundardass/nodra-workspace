import type { ReactNode } from "react";
import type { NodraForm } from "@/components/doctype/templates/doctype-form-template";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type UserType = "System Manager" | "Website User";
export type UserFormValues = {
  email: string;
  first_name: string;
  last_name: string;
  user_type: UserType;
  default_factory: string;
  enabled: boolean;
  roles: string[];
  password?: string;
};

type UserFormProps = {
  form: NodraForm;
  mode: "create" | "edit";
  roles: { name: string }[];
  factories: { name: string }[];
};

function FieldRow({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export function UserForm({ form, mode, roles, factories }: UserFormProps) {
  return (
    <div className="min-w-0 space-y-5">
      <section className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <form.Field name="email">
          {(field) => (
            <FieldRow label="Email *" htmlFor={field.name}>
              <Input
                id={field.name}
                name={field.name}
                type="email"
                autoComplete="email"
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                required
                disabled={mode === "edit"}
              />
              {mode === "edit" && (
                <p className="text-muted-foreground">
                  Email is the account ID and cannot be changed here.
                </p>
              )}
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="user_type">
          {(field) => (
            <FieldRow label="User Type" htmlFor={field.name}>
              <select
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "System Manager")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm font-semibold"
              >
                <option value="System Manager">System Manager</option>
                <option value="Website User">Website User</option>
              </select>
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="first_name">
          {(field) => (
            <FieldRow label="First Name *" htmlFor={field.name}>
              <Input
                id={field.name}
                name={field.name}
                autoComplete="given-name"
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                required
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="last_name">
          {(field) => (
            <FieldRow label="Last Name" htmlFor={field.name}>
              <Input
                id={field.name}
                name={field.name}
                autoComplete="family-name"
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="default_factory">
          {(field) => (
            <FieldRow label="Default Factory" htmlFor={field.name}>
              <select
                id={field.name}
                name={field.name}
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm font-semibold"
              >
                <option value="">No factory</option>
                {factories.map((factory) => (
                  <option key={factory.name} value={factory.name}>
                    {factory.name}
                  </option>
                ))}
              </select>
            </FieldRow>
          )}
        </form.Field>

        <form.Field name="password">
          {(field) => (
            <FieldRow
              label={mode === "create" ? "Initial Password *" : "New Password"}
              htmlFor={field.name}
            >
              <Input
                id={field.name}
                name={field.name}
                type="password"
                autoComplete="new-password"
                minLength={8}
                required={mode === "create"}
                value={String(field.state.value ?? "")}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
              <p className=" text-muted-foreground">
                {mode === "create"
                  ? "Use at least 8 characters."
                  : "Leave blank to keep the current password."}
              </p>
            </FieldRow>
          )}
        </form.Field>
      </section>

      <section className="space-y-3 rounded-md border p-4">
        <div>
          <h3 className="text-sm font-semibold">Access and Roles</h3>
          <p className=" text-muted-foreground">
            Assign roles to control this user's access.
          </p>
        </div>

        <form.Field name="roles">
          {(field) => {
            const selected = Array.isArray(field.state.value)
              ? (field.state.value as string[])
              : [];

            return roles.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No roles are available.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {roles.map((role) => (
                  <div key={role.name} className="flex items-center gap-2">
                    <Checkbox
                      id={`user-role-${role.name}`}
                      checked={selected.includes(role.name)}
                      onCheckedChange={(checked) => {
                        field.handleChange(
                          checked === true
                            ? [...new Set([...selected, role.name])]
                            : selected.filter((item) => item !== role.name),
                        );
                      }}
                    />
                    <Label htmlFor={`user-role-${role.name}`}>
                      {role.name}
                    </Label>
                  </div>
                ))}
              </div>
            );
          }}
        </form.Field>
      </section>

      <form.Field name="enabled">
        {(field) => (
          <div className="flex items-center gap-2">
            <Checkbox
              id="user-enabled"
              checked={field.state.value === true}
              onCheckedChange={(checked) =>
                field.handleChange(checked === true)
              }
            />
            <Label htmlFor="user-enabled">Account enabled</Label>
          </div>
        )}
      </form.Field>
    </div>
  );
}
