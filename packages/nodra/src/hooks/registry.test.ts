import { describe, expect, it, vi } from "vitest";
import { EventEmitter } from "../events/emitter";
import { HookRegistryManager } from "./registry";

function createHooks(handlers: Record<string, (...args: unknown[]) => unknown>) {
  const resolver = vi.fn((_app: string, path: string) => handlers[path]);
  return {
    hooks: new HookRegistryManager(new EventEmitter(), resolver),
    resolver,
  };
}

describe("HookRegistryManager", () => {
  it("resolves and executes configured document hooks in priority order", async () => {
    const calls: string[] = [];
    const { hooks, resolver } = createHooks({
      "app.handlers.record.before_save": () => calls.push("specific"),
      "app.handlers.common.before_save": () => calls.push("wildcard"),
    });

    hooks.registerAppHooks("app", {
      doc_events: {
        Record: { before_save: "app.handlers.record.before_save" },
        "*": { before_save: "app.handlers.common.before_save" },
      },
    });

    await hooks.executeDocHooks("Record", "before_save", { name: "REC-1" });

    expect(calls).toEqual(["specific", "wildcard"]);
    expect(resolver).toHaveBeenCalledTimes(2);
    expect(hooks.getRegistryInfo().docHooks).toBe(2);
  });

  it("supports multiple handlers for one document event", async () => {
    const calls: string[] = [];
    const { hooks } = createHooks({
      "app.handlers.first": () => calls.push("first"),
      "app.handlers.second": () => calls.push("second"),
    });

    hooks.registerAppHooks("app", {
      doc_events: { Record: { after_insert: ["app.handlers.first", "app.handlers.second"] } },
    });
    await hooks.executeDocHooks("Record", "after_insert", { name: "REC-2" });

    expect(calls).toEqual(["first", "second"]);
  });

  it("executes boot hooks and merges their returned context", async () => {
    const { hooks } = createHooks({
      "app.handlers.boot_one": () => ({ first: true }),
      "app.handlers.boot_two": () => ({ second: true }),
    });
    hooks.registerAppHooks("app", {
      boot_session: ["app.handlers.boot_one", "app.handlers.boot_two"],
    });

    await expect(hooks.executeBootHooks({ user: "user@example.com" })).resolves.toEqual({
      first: true,
      second: true,
    });
  });

  it("executes standard and cron scheduled hooks", async () => {
    const calls: string[] = [];
    const { hooks } = createHooks({
      "app.handlers.hourly": () => calls.push("hourly"),
      "app.handlers.cron": () => calls.push("cron"),
    });
    hooks.registerAppHooks("app", {
      scheduler_events: {
        hourly: ["app.handlers.hourly"],
        cron: { "*/5 * * * *": "app.handlers.cron" },
      },
    });

    await hooks.executeScheduledHooks("hourly", "hourly-task");
    await hooks.executeScheduledHooks("*/5 * * * *", "cron-task");
    expect(calls).toEqual(["hourly", "cron"]);
  });

  it("resolves method overrides to the actual exported function", () => {
    const override = vi.fn().mockReturnValue("overridden");
    const { hooks } = createHooks({ "app.handlers.custom_method": override });
    hooks.registerAppHooks("app", {
      override_whitelisted_methods: {
        "core.method": "app.handlers.custom_method",
      },
    });

    expect(hooks.getMethodOverride("core.method")).toBe(override);
    expect(hooks.getMethodOverride("missing.method")).toBeUndefined();
  });

  it("passes mutable document data and event metadata to document handlers", async () => {
    const handler = vi.fn((doc: unknown, event: unknown) => {
      const document = doc as Record<string, unknown>;
      document.title = "Updated by hook";
      expect(event).toMatchObject({
        type: "doc:before_save",
        doctype: "Record",
        name: "REC-3",
        operation: "before_save",
      });
    });
    const { hooks } = createHooks({ "app.handlers.before_save": handler });
    hooks.registerAppHooks("app", {
      doc_events: { Record: { before_save: "app.handlers.before_save" } },
    });
    const doc: Record<string, unknown> = { name: "REC-3", title: "Original" };

    await hooks.executeDocHooks("Record", "before_save", doc);

    expect(handler).toHaveBeenCalledOnce();
    expect(doc.title).toBe("Updated by hook");
  });

  it("propagates document hook failures so the ORM can roll back", async () => {
    const { hooks } = createHooks({
      "app.handlers.failing": () => {
        throw new Error("hook failed");
      },
    });
    hooks.registerAppHooks("app", {
      doc_events: { Record: { before_save: "app.handlers.failing" } },
    });

    await expect(
      hooks.executeDocHooks("Record", "before_save", { name: "REC-4" }),
    ).rejects.toThrow("hook failed");
  });

  it("fails registration when a configured handler cannot be resolved", () => {
    const { hooks } = createHooks({});
    expect(() =>
      hooks.registerAppHooks("app", {
        doc_events: { Record: { before_save: "app.handlers.missing" } },
      }),
    ).toThrow('Unable to resolve hook "app.handlers.missing" for app "app"');
    expect(hooks.getRegistryInfo().docHooks).toBe(0);
  });

  it("does not silently register placeholders when no resolver is supplied", () => {
    const hooks = new HookRegistryManager(new EventEmitter());
    expect(() =>
      hooks.registerAppHooks("app", {
        boot_session: "app.handlers.boot",
      }),
    ).toThrow('Unable to resolve hook "app.handlers.boot" for app "app"');
  });
});
