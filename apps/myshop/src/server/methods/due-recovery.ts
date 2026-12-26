import { Document } from "nodra/core/document/document";
import type { MethodRegistry } from "nodra";
import { toTableName } from "nodra/core/doctype/naming";

import { getNodra } from "../nodra-app";
import { serialise } from "../http";

type RecoveryInput = Record<string, unknown>;

function textValue(value: unknown): string {
  return String(value ?? "").trim();
}

function dateValue(value: unknown, label: string, optional = false): string {
  const valueText = textValue(value);
  if (!valueText && optional) return "";
  const parsed = new Date(`${valueText}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valueText) ||
      !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== valueText) {
    throw new Error(`${label} must be a valid date.`);
  }
  return valueText;
}

export function registerDueRecoveryMethods(registry: MethodRegistry): void {
  registry.register(
    "accounting.create_recovery_activity",
    async (ctx) => {
      const raw = ctx.args.data;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new Error("Recovery activity details are required.");
      }
      const data = raw as RecoveryInput;
      const buyer = textValue(data.buyer);
      const invoice = textValue(data.invoice);
      const contactType = textValue(data.contact_type);
      const notes = textValue(data.notes);
      const status = textValue(data.status) || "Contacted";
      const handledBy = textValue(data.handled_by);
      const assignedTo = textValue(data.assigned_to);
      const promisedAmount = Number(data.promised_amount ?? 0);

      if (!buyer) throw new Error("Buyer is required.");
      if (!notes) throw new Error("Discussion notes are required.");
      if (!["Phone", "Visit", "Email", "WhatsApp", "Other"].includes(contactType)) {
        throw new Error("Select a valid contact type.");
      }
      if (!Number.isFinite(promisedAmount) || promisedAmount < 0) {
        throw new Error("Promised amount cannot be negative.");
      }
      const validStatuses = ["Not Contacted", "Contacted", "Payment Promised", "Follow-up Required", "Disputed", "Escalated", "Partially Paid", "Recovered"];
      if (!validStatuses.includes(status)) throw new Error("Select a valid recovery status.");
      const promisedDate = dateValue(data.promised_date, "Promised payment date", true);
      if (status === "Payment Promised" && promisedAmount > 0 && !promisedDate) {
        throw new Error("A promised payment date is required when recording a payment promise.");
      }

      const app = await getNodra();
      const buyers = await app.db.query<{ name: string }>(
        `SELECT name FROM ${toTableName("Party")} WHERE name = $1 LIMIT 1`,
        [buyer],
      );
      if (!buyers.length) throw new Error("Selected buyer was not found.");

      if (invoice) {
        const invoices = await app.db.query<{ buyer: string }>(
          `SELECT buyer FROM ${toTableName("SalesInvoice")} WHERE name = $1 AND docstatus = 51 LIMIT 1`,
          [invoice],
        );
        if (!invoices.length || invoices[0].buyer !== buyer) {
          throw new Error("The selected invoice does not belong to this buyer.");
        }
      }

      const employeeIds = [handledBy, assignedTo].filter(Boolean);
      if (employeeIds.length) {
        const activeUsers = await app.db.query<{ name: string }>(
          `SELECT name FROM ${toTableName("User")} WHERE enabled = true AND name IN (${employeeIds.map((_, index) => `${index + 1}`).join(", ")})`,
          employeeIds,
        );
        if (activeUsers.length !== new Set(employeeIds).size) {
          throw new Error("Select valid active employees for recovery assignment.");
        }
      }

      const meta = app.registry.get("RecoveryActivity");
      if (!meta) throw new Error("RecoveryActivity DocType is not registered.");

      const contactDate = textValue(data.contact_date) || new Date().toISOString().slice(0, 16);
      const doc = new Document(meta, {
        buyer,
        invoice: invoice || null,
        contact_date: contactDate,
        contact_type: contactType,
        contact_person: textValue(data.contact_person),
        handled_by: handledBy || null,
        assigned_to: assignedTo || null,
        notes,
        response: textValue(data.response),
        promised_amount: promisedAmount,
        promised_date: promisedDate || null,
        next_follow_up_date: dateValue(data.next_follow_up_date, "Next follow-up date", true) || null,
        status,
        resolution_notes: textValue(data.resolution_notes),
      });
      const saved = await app.orm.insert(doc);
      return serialise(saved);
    },
    { requireAuth: true },
  );

  registry.register(
    "accounting.get_recovery_activities",
    async (ctx) => {
      const buyer = textValue(ctx.args.buyer);
      const status = textValue(ctx.args.status);
      const fromDate = dateValue(ctx.args.from_date, "From date", true);
      const toDate = dateValue(ctx.args.to_date, "To date", true);
      if (fromDate && toDate && fromDate > toDate) {
        throw new Error("From date cannot be after To date.");
      }

      const params: unknown[] = [];
      const conditions: string[] = [];
      if (buyer) {
        params.push(buyer);
        conditions.push(`activity.buyer = $${params.length}`);
      }
      if (status && status !== "All") {
        params.push(status);
        conditions.push(`activity.status = $${params.length}`);
      }
      if (fromDate) {
        params.push(fromDate);
        conditions.push(`activity.contact_date::date >= $${params.length}::date`);
      }
      if (toDate) {
        params.push(toDate);
        conditions.push(`activity.contact_date::date <= $${params.length}::date`);
      }

      const app = await getNodra();
      const [rows, users] = await Promise.all([
        app.db.query<Record<string, unknown>>(
          `SELECT activity.*, party.title AS buyer_title,
                  invoice.invoice_date, invoice.due_date,
                  handled.full_name AS handled_by_name,
                  assigned.full_name AS assigned_to_name
           FROM ${toTableName("RecoveryActivity")} AS activity
           LEFT JOIN ${toTableName("Party")} AS party ON party.name = activity.buyer
           LEFT JOIN ${toTableName("SalesInvoice")} AS invoice ON invoice.name = activity.invoice
           LEFT JOIN ${toTableName("User")} AS handled ON handled.name = activity.handled_by
           LEFT JOIN ${toTableName("User")} AS assigned ON assigned.name = activity.assigned_to
           ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
           ORDER BY activity.contact_date DESC, activity.creation DESC
           LIMIT 500`,
          params,
        ),
        app.db.query<{ name: string; full_name: string; email: string }>(
          `SELECT name, full_name, email FROM ${toTableName("User")}
           WHERE enabled = true ORDER BY full_name ASC`,
        ),
      ]);
      return {
        records: rows.map((row) => ({
          ...row,
          promised_amount: Number(row.promised_amount ?? 0),
        })),
        users,
      };
    },
    { requireAuth: true },
  );
}
