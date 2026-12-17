import { describe, expect, it, vi } from "vitest";
import { DefaultMethodRegistry } from "../api/method";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { registerDocumentMethods } from "./document";
import type { DocumentMethodApp } from "./document";

const meta: DocTypeDefinition = {
  name: "Test Record",
  module: "Test",
  naming_rule: "autoincrement",
  is_submittable: false,
  is_child: false,
  is_single: false,
  is_tree: false,
  is_virtual: false,
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }],
  permissions: [
    {
      role: "Test User",
      read: true,
      write: true,
      create: true,
      delete: true,
      submit: false,
      cancel: false,
      amend: false,
      if_owner: false,
    },
  ],
};

const document = {
  doctype: "Test Record",
  name: "TEST-001",
  getData: () => ({
    doctype: "Test Record",
    name: "TEST-001",
    owner: "user@example.com",
    title: "Example",
  }),
};

function createMethods() {
  const orm = {
    getDoc: vi.fn().mockResolvedValue(document),
    getList: vi.fn().mockResolvedValue([document]),
    getCount: vi.fn().mockResolvedValue(1),
    transition: vi.fn().mockResolvedValue(document),
  };
  const resource = {
    create: vi.fn().mockResolvedValue(document),
    update: vi.fn().mockResolvedValue(document),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const app = {
    registry: { get: vi.fn().mockReturnValue(meta) },
    orm,
    resource,
  } as unknown as DocumentMethodApp;
  const methods = new DefaultMethodRegistry();

  registerDocumentMethods(methods, async () => app);

  const execute = (method: string, args: Record<string, unknown> = {}) =>
    methods.execute(method, {
      args,
      user: { email: "user@example.com", roles: ["Test User"] },
      request: {
        httpMethod: "POST",
        headers: { get: () => null },
      },
    });

  return { methods, execute, app, orm, resource };
}

describe("framework document methods", () => {
  it("returns a document after checking read permission", async () => {
    const { execute, orm } = createMethods();

    await expect(
      execute("document.get", { doctype: "Test Record", name: "TEST-001" }),
    ).resolves.toEqual({ document: document.getData() });

    expect(orm.getDoc).toHaveBeenCalledWith("Test Record", "TEST-001");
  });

  it("lists documents with validated filters and pagination metadata", async () => {
    const { execute, orm } = createMethods();

    await expect(
      execute("document.list", {
        doctype: "Test Record",
        filters: { title: "Example" },
        limit: 25,
        offset: 10,
      }),
    ).resolves.toEqual({
      documents: [document.getData()],
      total_count: 1,
      limit: 25,
      offset: 10,
    });

    expect(orm.getList).toHaveBeenCalledWith(
      "Test Record",
      expect.objectContaining({
        filters: { title: "Example" },
        limit: 25,
        offset: 10,
      }),
    );
    expect(orm.getCount).toHaveBeenCalledWith(
      "Test Record",
      { title: "Example" },
      undefined,
    );
  });

  it("rejects malformed filter tuples before querying", async () => {
    const { execute, orm } = createMethods();

    await expect(
      execute("document.list", {
        doctype: "Test Record",
        filters: [["title", "contains", "Example"]],
      }),
    ).rejects.toThrow('"filters" contains an invalid filter tuple');

    expect(orm.getList).not.toHaveBeenCalled();
  });

  it("routes create and update through ResourceAPI", async () => {
    const { execute, resource } = createMethods();

    await execute("document.create", {
      doctype: "Test Record",
      doc: { title: "New" },
    });
    await execute("document.update", {
      doctype: "Test Record",
      name: "TEST-001",
      doc: { title: "Changed" },
    });

    expect(resource.create).toHaveBeenCalledWith("Test Record", {
      title: "New",
    });
    expect(resource.update).toHaveBeenCalledWith(
      "Test Record",
      "TEST-001",
      { title: "Changed" },
    );
  });

  it("routes workflow transition through ORM after authorization", async () => {
    const { execute, orm } = createMethods();

    await expect(
      execute("document.transition", {
        doctype: "Test Record",
        name: "TEST-001",
        action: "Approve",
      }),
    ).resolves.toEqual({ document: document.getData() });

    expect(orm.transition).toHaveBeenCalledWith(document, "Approve");
  });

  it("routes deletion through ResourceAPI after authorization", async () => {
    const { execute, resource } = createMethods();

    await expect(
      execute("document.delete", {
        doctype: "Test Record",
        name: "TEST-001",
      }),
    ).resolves.toEqual({
      deleted: true,
      doctype: "Test Record",
      name: "TEST-001",
    });

    expect(resource.delete).toHaveBeenCalledWith("Test Record", "TEST-001");
  });

  it("rejects document reads when the caller lacks read permission", async () => {
    const { methods, orm } = createMethods();

    await expect(
      methods.execute("document.get", {
        args: { doctype: "Test Record", name: "TEST-001" },
        user: { email: "outsider@example.com", roles: ["Other Role"] },
        request: {
          httpMethod: "POST",
          headers: { get: () => null },
        },
      }),
    ).rejects.toThrow("You do not have permission to read Test Record");

    expect(orm.getDoc).toHaveBeenCalledWith("Test Record", "TEST-001");
  });

  it("rejects document creation before calling ResourceAPI without create permission", async () => {
    const { methods, resource } = createMethods();

    await expect(
      methods.execute("document.create", {
        args: { doctype: "Test Record", doc: { title: "New" } },
        user: { email: "outsider@example.com", roles: ["Other Role"] },
        request: {
          httpMethod: "POST",
          headers: { get: () => null },
        },
      }),
    ).rejects.toThrow("You do not have permission to create Test Record");

    expect(resource.create).not.toHaveBeenCalled();
  });

  it("requires authentication for document methods", async () => {
    const { methods } = createMethods();

    await expect(
      methods.execute("document.get", {
        args: { doctype: "Test Record", name: "TEST-001" },
        request: {
          httpMethod: "POST",
          headers: { get: () => null },
        },
      }),
    ).rejects.toThrow("Authentication required");
  });
});
