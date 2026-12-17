/**
 * Builds the workflow runtime used by document lifecycle operations.
 *
 * This adapter keeps workflow-definition setup out of CRUD orchestration.
 * Transaction ownership and persistence remain with the ORM.
 */

import type { DocTypeDefinition } from "../../core/doctype/schema";
import {
  toWorkflowDefinition,
  WorkflowExecutor,
  WorkflowManager,
} from "../../workflow";

export function createWorkflowLifecycle(meta: DocTypeDefinition) {
  const definition = toWorkflowDefinition(meta);

  if (!definition) {
    return undefined;
  }

  const manager = new WorkflowManager();
  manager.registerWorkflow(definition);

  return {
    manager,
    executor: new WorkflowExecutor(manager),
    stateField: definition.workflow_state_field || "workflow_state",
  };
}
