import { describe, expect, it, vi } from "vitest";
import { DefaultMethodRegistry, formatMethodError, methodErrorStatus, logging } from "./method";

const request = {
  httpMethod: "POST",
  headers: { get: () => null },
};

describe("DefaultMethodRegistry method overrides", () => {
  it("executes the override instead of the original method", async () => {
    const registry = new DefaultMethodRegistry();
    const original = vi.fn().mockResolvedValue("original");
    const override = vi.fn().mockResolvedValue("override");
    registry.register("sales.create", original, { requireAuth: true });
    registry.setOverrideResolver((path) =>
      path === "sales.create" ? override : undefined,
    );

    await expect(
      registry.execute("sales.create", {
        request,
        user: { email: "user@example.com", roles: ["Sales User"] },
        args: { title: "Example" },
      }),
    ).resolves.toBe("override");

    expect(override).toHaveBeenCalledOnce();
    expect(override.mock.calls[0]?.[0]).toMatchObject({
      method: "sales.create",
      args: { title: "Example" },
    });
    expect(original).not.toHaveBeenCalled();
  });

  it("enforces authentication before invoking an override", async () => {
    const registry = new DefaultMethodRegistry();
    const override = vi.fn().mockResolvedValue("override");
    registry.register("sales.create", vi.fn(), { requireAuth: true });
    registry.setOverrideResolver(() => override);

    await expect(
      registry.execute("sales.create", { request }),
    ).rejects.toThrow("Authentication required");

    expect(override).not.toHaveBeenCalled();
  });

  it("runs method middleware before invoking an override", async () => {
    const registry = new DefaultMethodRegistry();
    const order: string[] = [];
    registry.register(
      "sales.create",
      () => order.push("original"),
      {
        middleware: [
          async (_ctx, next) => {
            order.push("middleware:before");
            const result = await next();
            order.push("middleware:after");
            return result;
          },
        ],
      },
    );
    registry.setOverrideResolver(() => () => {
      order.push("override");
      return "done";
    });

    await registry.execute("sales.create", { request });
    expect(order).toEqual(["middleware:before", "override", "middleware:after"]);
  });

  it("uses server-selected roles for method authorization", async () => {
    const registry = new DefaultMethodRegistry();
    const handler = vi.fn();
    registry.register("stock.post_movement", handler, {
      requiredRoles: ["Operator"],
    });

    await expect(
      registry.execute("stock.post_movement", {
        request,
        user: {
          email: "factory@example.com",
          roles: ["Factory Manager", "Operator"],
          permissionRoles: ["Factory Manager"],
        },
      }),
    ).rejects.toThrow("You need one of these roles");

    expect(handler).not.toHaveBeenCalled();
  });

  it("checks required roles before running method middleware", async () => {
    const registry = new DefaultMethodRegistry();
    const middleware = vi.fn();
    const handler = vi.fn();

    registry.register("reports.export", handler, {
      requiredRoles: ["System Manager"],
      middleware: [middleware],
    });

    await expect(
      registry.execute("reports.export", {
        request,
        user: { email: "user@example.com", roles: ["Sales User"] },
      }),
    ).rejects.toThrow("You need one of these roles");

    expect(middleware).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });
});


describe("method error formatting", () => {
  it("sanitizes unknown internal errors", () => {
    expect(formatMethodError(new Error("sensitive SQL detail"))).toEqual({
      type: "InternalServerError", code: "INTERNAL_ERROR",
      message: "An unexpected error occurred", httpStatus: 500,
    });
    expect(methodErrorStatus(new Error("sensitive SQL detail"))).toBe(500);
  });

  it("preserves legacy ORM permission errors", () => {
    const error = Object.assign(new Error("Not allowed"), { name: "PermissionError" });
    expect(methodErrorStatus(error)).toBe(403);
    expect(formatMethodError(error)).toMatchObject({
      code: "PERMISSION_DENIED", message: "Not allowed", httpStatus: 403,
    });
  });
});


describe("method request IDs and diagnostics", () => {
  it("keeps a supplied request ID in context and logs structured diagnostics", async () => {
    const registry = new DefaultMethodRegistry();
    const info = vi.fn();
    const errorLog = vi.fn();
    registry.use(logging({ info, error: errorLog }));
    registry.register("sales.fail", () => { throw new Error("private failure"); });
    await expect(registry.execute("sales.fail", { request, requestId: "req_sales_123" })).rejects.toThrow("private failure");
    expect(errorLog).toHaveBeenCalledOnce();
    expect(errorLog.mock.calls[0]?.[0]).toMatchObject({
      requestId: "req_sales_123", ok: false,
      err: { requestId: "req_sales_123", type: "InternalServerError", stack: expect.stringContaining("private failure") },
    });
  });
  it("generates a request ID when the transport does not provide one", async () => {
    const registry = new DefaultMethodRegistry();
    let requestId = "";
    registry.register("sales.read", (ctx) => { requestId = ctx.requestId; return "ok"; });
    await registry.execute("sales.read", { request });
    expect(requestId).toMatch(/^[0-9a-f-]{36}$/i);
  });
  it("includes request ID when formatting a transport response", () => {
    expect(formatMethodError(new Error("private"), "req_api")).toMatchObject({ requestId: "req_api", httpStatus: 500 });
  });
});
