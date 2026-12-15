import { describe, expect, it, vi } from "vitest";
import { ResourceAPI } from "./resource";
import type { ORM } from "../orm/crud";
import type { DocTypeRegistry } from "../core/doctype/registry";
import type { Document } from "../core/document/document";

function createResource() {
  const doc = { doctype: "Test", name: "TEST-001" } as Document;
  const orm = {
    getFirst: vi.fn().mockResolvedValue(doc),
    getCount: vi.fn().mockResolvedValue(7),
    exists: vi.fn().mockResolvedValue(true),
    getDoc: vi.fn().mockResolvedValue(doc),
    submit: vi.fn().mockResolvedValue(doc),
    cancel: vi.fn().mockResolvedValue(doc),
    transition: vi.fn().mockResolvedValue(doc),
  } as unknown as ORM;
  const registry = {} as unknown as DocTypeRegistry;
  return { resource: new ResourceAPI(orm, registry), orm, doc };
}

describe("ResourceAPI query and lifecycle methods", () => {
  it("delegates getFirst with its filters and projection", async () => {
    const { resource, orm, doc } = createResource();
    const options = {
      filters: { enabled: true },
      fields: ["name", "title"],
      orderBy: "title asc",
    };

    await expect(resource.getFirst("Test", options)).resolves.toBe(doc);
    expect(orm.getFirst).toHaveBeenCalledWith("Test", options);
  });

  it("delegates count and exists to the ORM", async () => {
    const { resource, orm } = createResource();

    await expect(resource.count("Test", { enabled: true })).resolves.toBe(7);
    await expect(resource.exists("Test", "TEST-001")).resolves.toBe(true);

    expect(orm.getCount).toHaveBeenCalledWith(
      "Test",
      { enabled: true },
      undefined,
    );
    expect(orm.exists).toHaveBeenCalledWith("Test", "TEST-001");
  });

  it("loads the current document before submit and cancel", async () => {
    const { resource, orm, doc } = createResource();

    await expect(resource.submit("Test", "TEST-001")).resolves.toBe(doc);
    await expect(resource.cancel("Test", "TEST-001")).resolves.toBe(doc);

    expect(orm.getDoc).toHaveBeenCalledTimes(2);
    expect(orm.submit).toHaveBeenCalledWith(doc);
    expect(orm.cancel).toHaveBeenCalledWith(doc);
  });

  it("loads the current document before a workflow transition", async () => {
    const { resource, orm, doc } = createResource();

    await expect(
      resource.transition("Test", "TEST-001", "Approve"),
    ).resolves.toBe(doc);

    expect(orm.getDoc).toHaveBeenCalledWith("Test", "TEST-001");
    expect(orm.transition).toHaveBeenCalledWith(doc, "Approve");
  });
});
