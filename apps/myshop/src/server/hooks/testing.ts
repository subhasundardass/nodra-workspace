import type { WorkflowActionHooks } from "nodra/orm/workflow-hooks.js";

export const testingHooks: WorkflowActionHooks = {
  "TeaTesting.Confirm": async ({ orm, doc }) => {
    const lotName = doc.get("lot");

    if (typeof lotName !== "string" || !lotName) {
      throw new Error(
        "A Lot must be selected before testing can be completed.",
      );
    }

    const lot = await orm.getDoc("Lots", lotName);

    if (lot.get("docstatus") !== 51) {
      throw new Error(
        "Testing cannot be completed because the linked Lot is not Confirmed.",
      );
    }

    if (!doc.get("sample_date")) {
      throw new Error("Testing Date is required.");
    }

    if (!doc.get("tested_grade")) {
      throw new Error("Tested Grade is required before completing testing.");
    }
  },
};
