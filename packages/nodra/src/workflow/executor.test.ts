import { describe, expect, it } from "vitest";
import { WorkflowExecutor } from "./executor";
import { WorkflowManager } from "./workflow";
import type { WorkflowDefinition } from "./types";

function createWorkflow(): WorkflowDefinition {
  return {
    name: "Review Workflow",
    document_type: "Review",
    is_active: true,
    workflow_state_field: "review_state",
    states: [
      { state: "Draft", doc_status: 0, is_initial: true },
      { state: "Approved", doc_status: 1, is_final: true },
    ],
    transitions: [
      {
        from_state: "Draft",
        to_state: "Approved",
        action: "Approve",
        allowed_roles: ["Manager"],
      },
    ],
  };
}

function createExecutor(): WorkflowExecutor {
  const manager = new WorkflowManager();
  manager.registerWorkflow(createWorkflow());
  return new WorkflowExecutor(manager);
}

describe("WorkflowExecutor", () => {
  it("initializes the configured initial state and document status", () => {
    const executor = createExecutor();
    const doc: Record<string, unknown> = { name: "REV-001", docstatus: 0 };

    executor.initializeDocument("Review", doc, "manager@example.com");

    expect(doc.review_state).toBe("Draft");
    expect(doc.docstatus).toBe(0);
  });

  it("does not overwrite an explicitly assigned workflow state", () => {
    const executor = createExecutor();
    const doc: Record<string, unknown> = {
      name: "REV-002",
      review_state: "Approved",
      docstatus: 1,
    };

    executor.initializeDocument("Review", doc, "manager@example.com");

    expect(doc.review_state).toBe("Approved");
    expect(doc.docstatus).toBe(1);
  });

  it("synchronizes docstatus when an explicit state is supplied", () => {
    const executor = createExecutor();
    const doc: Record<string, unknown> = {
      name: "REV-002A",
      review_state: "Approved",
      docstatus: 0,
    };

    executor.initializeDocument("Review", doc, "manager@example.com");

    expect(doc.review_state).toBe("Approved");
    expect(doc.docstatus).toBe(1);
  });

  it("rejects an explicitly assigned state that is not in the workflow", () => {
    const executor = createExecutor();
    const doc: Record<string, unknown> = {
      name: "REV-002B",
      review_state: "Unknown",
      docstatus: 0,
    };

    expect(() =>
      executor.initializeDocument("Review", doc, "manager@example.com"),
    ).toThrow('Invalid workflow state "Unknown" for Review');
  });

  it("applies an authorized transition and synchronizes docstatus", async () => {
    const executor = createExecutor();
    const doc: Record<string, unknown> = {
      name: "REV-003",
      review_state: "Draft",
      docstatus: 0,
    };

    await executor.applyTransition(
      "Review",
      doc,
      "Approve",
      "manager@example.com",
      ["Manager"],
    );

    expect(doc.review_state).toBe("Approved");
    expect(doc.docstatus).toBe(1);
  });

  it("rejects a transition when the user's roles are not allowed", async () => {
    const executor = createExecutor();
    const doc: Record<string, unknown> = {
      name: "REV-004",
      review_state: "Draft",
      docstatus: 0,
    };

    await expect(
      executor.applyTransition(
        "Review",
        doc,
        "Approve",
        "staff@example.com",
        ["Staff"],
      ),
    ).rejects.toThrow('not allowed to perform action "Approve"');

    expect(doc.review_state).toBe("Draft");
    expect(doc.docstatus).toBe(0);
  });

  it("returns no actions for a final state", () => {
    const executor = createExecutor();
    const actions = executor.getDocumentActions(
      "Review",
      { name: "REV-005", review_state: "Approved" },
      ["Manager"],
    );

    expect(actions).toEqual([]);
  });
});
