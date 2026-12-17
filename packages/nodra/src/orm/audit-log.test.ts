import { describe, expect, it, vi } from "vitest";
import { buildAuditChanges, recordAuditLog } from "./audit-log";

describe("Audit Log child-table snapshots", () => {
  it("detects changes inside child-table rows", () => {
    const changes = buildAuditChanges(
      {
        items: [
          { name: "ROW-1", item_code: "TEA-A", qty: 2 },
        ],
      },
      {
        items: [
          { name: "ROW-1", item_code: "TEA-A", qty: 3 },
        ],
      },
    );

    expect(changes).toEqual({
      items: {
        before: [{ name: "ROW-1", item_code: "TEA-A", qty: 2 }],
        after: [{ name: "ROW-1", item_code: "TEA-A", qty: 3 }],
      },
    });
  });

  it("does not create an update entry when parent and child snapshots are unchanged", async () => {
    const db = { execute: vi.fn(async (_sql: string, _params?: unknown[]) => 1) };

    const recorded = await recordAuditLog(db, {
      name: "AUD-001",
      referenceDoctype: "Sales Invoice",
      referenceName: "INV-001",
      action: "update",
      before: { items: [{ name: "ROW-1", qty: 2 }] },
      after: { items: [{ name: "ROW-1", qty: 2 }] },
    });

    expect(recorded).toBe(false);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it("records submit and cancel lifecycle actions even when snapshots are unchanged", async () => {
    const db = { execute: vi.fn(async (_sql: string, _params?: unknown[]) => 1) };

    for (const action of ["submit", "cancel"] as const) {
      await recordAuditLog(db, {
        name: `AUD-${action}`,
        referenceDoctype: "Sales Invoice",
        referenceName: "INV-001",
        action,
        before: { docstatus: action === "submit" ? 0 : 1 },
        after: { docstatus: action === "submit" ? 1 : 2 },
      });
    }

    expect(db.execute).toHaveBeenCalledTimes(2);
    expect(db.execute.mock.calls[0]?.[1]?.[8]).toBe("submit");
    expect(db.execute.mock.calls[1]?.[1]?.[8]).toBe("cancel");
  });
});
