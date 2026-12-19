import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type UserType = "System User" | "Website User";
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
  mode: "create" | "edit";
  roles: { name: string }[];
  factories: { name: string }[];
  initialValues?: Partial<UserFormValues>;
  saving?: boolean;
  onCancel: () => void;
  onSubmit: (values: UserFormValues) => Promise<void>;
};

export function UserForm({
  mode,
  roles,
  factories,
  initialValues,
  saving = false,
  onCancel,
  onSubmit,
}: UserFormProps) {
  const [email, setEmail] = useState(initialValues?.email ?? "");
  const [firstName, setFirstName] = useState(initialValues?.first_name ?? "");
  const [lastName, setLastName] = useState(initialValues?.last_name ?? "");
  const [password, setPassword] = useState("");
  const [userType, setUserType] = useState<UserType>(initialValues?.user_type === "Website User" ? "Website User" : "System User");
  const [defaultFactory, setDefaultFactory] = useState(initialValues?.default_factory ?? "");
  const [enabled, setEnabled] = useState(initialValues?.enabled ?? true);
  const [selectedRoles, setSelectedRoles] = useState<string[]>(initialValues?.roles ?? []);

  function toggleRole(role: string, checked: boolean | "indeterminate") {
    setSelectedRoles((current) =>
      checked === true
        ? [...new Set([...current, role])]
        : current.filter((item) => item !== role),
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!email.trim() || !firstName.trim() || (mode === "create" && !password)) {
      toast.error("Please complete all required fields.");
      return;
    }
    if (password && password.length < 8) {
      toast.error("Password must contain at least 8 characters.");
      return;
    }

    await onSubmit({
      email: email.trim().toLowerCase(),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      password,
      user_type: userType,
      default_factory: defaultFactory,
      enabled,
      roles: selectedRoles,
    });
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">{mode === "create" ? "Create User" : "Edit User"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "create" ? "Create an account and assign its roles." : "Update this account and its access."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="space-y-4 rounded-lg border p-5">
          <h2 className="font-medium">Basic Information</h2>
          <div className="space-y-2">
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={mode === "edit"}
            />
            {mode === "edit" && <p className="text-xs text-muted-foreground">Email is the account ID and cannot be changed here.</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="first-name">First Name *</Label>
              <Input id="first-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last-name">Last Name</Label>
              <Input id="last-name" value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border p-5">
          <h2 className="font-medium">Account Settings</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="user-type">User Type</Label>
              <Select value={userType} onValueChange={(value) => setUserType(value as UserType)}>
                <SelectTrigger id="user-type"><SelectValue placeholder="Select user type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="System User">System User</SelectItem>
                  <SelectItem value="Website User">Website User</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="default-factory">Default Factory</Label>
              <Select value={defaultFactory || "none"} onValueChange={(value) => setDefaultFactory(value === "none" ? "" : value)}>
                <SelectTrigger id="default-factory"><SelectValue placeholder="Select default factory" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No factory</SelectItem>
                  {factories.map((factory) => <SelectItem key={factory.name} value={factory.name}>{factory.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {factories.length === 0 && <p className="text-xs text-muted-foreground">No factories available.</p>}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{mode === "create" ? "Initial Password *" : "New Password"}</Label>
            <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required={mode === "create"} />
            <p className="text-xs text-muted-foreground">{mode === "create" ? "Use at least 8 characters." : "Leave blank to keep the current password."}</p>
          </div>
          <div className="flex items-center gap-3">
            <Checkbox id="enabled" checked={enabled} onCheckedChange={(checked) => setEnabled(checked === true)} />
            <Label htmlFor="enabled">Account enabled</Label>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border p-5">
          <div>
            <h2 className="font-medium">Roles</h2>
            <p className="mt-1 text-sm text-muted-foreground">Assign roles to control this user’s access.</p>
          </div>
          {roles.length === 0 ? (
            <p className="text-sm text-muted-foreground">No roles are available.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {roles.map((role) => (
                <div key={role.name} className="flex items-center gap-3">
                  <Checkbox id={`role-${role.name}`} checked={selectedRoles.includes(role.name)} onCheckedChange={(checked) => toggleRole(role.name, checked)} />
                  <Label htmlFor={`role-${role.name}`}>{role.name}</Label>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving..." : mode === "create" ? "Create User" : "Save Changes"}</Button>
        </div>
      </form>
    </div>
  );
}
