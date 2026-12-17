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
    getList: vi.fn().mockResolvedValue([doc]),
    getListCount: vi.fn().mockResolvedValue(12),
    insert: vi.fn().mockResolvedValue(doc),
    update: vi.fn().mockResolvedValue(doc),
    deleteDoc: vi.fn().mockResolvedValue(undefined),
  } as unknown as ORM;
  const registry = {
    get: vi.fn().mockReturnValue({ name: "Test", fields: [] }),
  } as unknown as DocTypeRegistry;
  return { resource: new ResourceAPI(orm, registry), orm, registry, doc };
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


describe("ResourceAPI CRUD methods", () => {
  it("delegates get to ORM", async () => {
    const { resource, orm, doc } = createResource();
    await expect(resource.get("Test", "TEST-001")).resolves.toBe(doc);
    expect(orm.getDoc).toHaveBeenCalledWith("Test", "TEST-001");
  });

  it("returns list data and count metadata using the same options", async () => {
    const { resource, orm, doc } = createResource();
    const options = { filters: { enabled: true }, limit: 5, offset: 10, orderBy: "name asc" };
    await expect(resource.list("Test", options)).resolves.toEqual({
      data: [doc],
      meta: { total_count: 12, limit: 5, offset: 10 },
    });
    expect(orm.getList).toHaveBeenCalledWith("Test", options);
    expect(orm.getListCount).toHaveBeenCalledWith("Test", options);
  });

  it("omits pagination metadata when it was not requested", async () => {
    const { resource } = createResource();
    await expect(resource.list("Test")).resolves.toEqual({
      data: [expect.objectContaining({ name: "TEST-001" })],
      meta: { total_count: 12 },
    });
  });

  it("validates the DocType and uses the document factory before insert", async () => {
    const { resource, orm, registry, doc } = createResource();
    const factory = vi.fn().mockReturnValue(doc);
    const api = new ResourceAPI(orm, registry, factory);
    const data = { title: "New" };

    await expect(api.create("Test", data)).resolves.toBe(doc);
    expect(registry.get).toHaveBeenCalledWith("Test");
    expect(factory).toHaveBeenCalledWith("Test", data);
    expect(orm.insert).toHaveBeenCalledWith(doc);
  });

  it("uses the default Document factory when no custom factory is supplied", async () => {
    const { resource, orm, registry } = createResource();
    await resource.create("Test", { title: "New" });
    expect(registry.get).toHaveBeenCalledWith("Test");
    expect(orm.insert).toHaveBeenCalledOnce();
  });

  it("loads a document and applies update fields before ORM update", async () => {
    const { resource, orm, doc } = createResource();
    const set = vi.fn();
    const current = { set } as unknown as Document;
    vi.mocked(orm.getDoc).mockResolvedValue(current);

    await expect(resource.update("Test", "TEST-001", { title: "Changed", enabled: true })).resolves.toBe(doc);
    expect(orm.getDoc).toHaveBeenCalledWith("Test", "TEST-001");
    expect(set).toHaveBeenNthCalledWith(1, "title", "Changed");
    expect(set).toHaveBeenNthCalledWith(2, "enabled", true);
    expect(orm.update).toHaveBeenCalledWith(current);
  });

  it("delegates delete to ORM", async () => {
    const { resource, orm } = createResource();
    await expect(resource.delete("Test", "TEST-001")).resolves.toBeUndefined();
    expect(orm.deleteDoc).toHaveBeenCalledWith("Test", "TEST-001");
  });
});
