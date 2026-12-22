/**
 * Query report executor
 */

import type { Pool } from "pg";
import type {
  QueryReportDefinition,
  ReportContext,
  ReportResult,
  ReportRow,
} from "./types";

/**
 * Query reports execute in a PostgreSQL READ ONLY transaction. This makes
 * the database enforce the read-only contract instead of relying on a small
 * set of SQL regular expressions.
 */
export class QueryReportExecutor {
  constructor(private pool: Pool) {}

  async execute(
    report: QueryReportDefinition,
    context: ReportContext,
  ): Promise<ReportResult> {
    this.validateReport(report);

    const filterValues = this.extractFilterValues(report, context);
    const client = await this.pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN READ ONLY");
      transactionStarted = true;

      const result = await client.query(report.query, filterValues);

      await client.query("COMMIT");
      transactionStarted = false;

      return {
        columns: report.columns,
        data: result.rows as ReportRow[],
        total_count: result.rowCount ?? 0,
      };
    } catch (error) {
      if (transactionStarted) {
        try {
          await client.query("ROLLBACK");
        } catch {
          // Preserve the original query or transaction error.
        }
      }

      throw error;
    } finally {
      client.release();
    }
  }

  private extractFilterValues(
    report: QueryReportDefinition,
    context: ReportContext,
  ): unknown[] {
    if (!report.filters?.length) return [];

    return report.filters.map((filter) => {
      const value = context.filters[filter.fieldname];
      const resolvedValue =
        value !== undefined ? value : filter.default;

      if (
        filter.reqd &&
        (resolvedValue === undefined ||
          resolvedValue === null ||
          resolvedValue === "")
      ) {
        throw new Error(`Required report filter "${filter.label || filter.fieldname}" is missing`);
      }

      return resolvedValue !== undefined ? resolvedValue : null;
    });
  }

  validateReport(report: QueryReportDefinition): void {
    if (!report.name) throw new Error("Report name is required");
    if (!report.query?.trim()) throw new Error("Report query is required");
    if (!report.columns?.length) {
      throw new Error("Report must have at least one column");
    }

    const query = report.query.trim();
    const statement = query.replace(
      /^(?:\s+|--[^\r\n]*(?:\r?\n|$)|\/\*[\s\S]*?\*\/)+/,
      "",
    );

    if (!/^(select|with)\b/i.test(statement)) {
      throw new Error("Query reports must use a SELECT or read-only WITH query");
    }

    if (query.replace(/;\s*$/, "").includes(";")) {
      throw new Error("Query reports must contain exactly one SQL statement");
    }
  }
}
