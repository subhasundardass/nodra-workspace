import type { DocTypeDefinition } from "../../core/doctype/schema";
import { generateHash } from "../../core/doctype/naming";
import { ValidationError } from "../../core/errors";
import type { Document } from "../../core/document/document";
import type { Queryable } from "../child-table/repository";

/**
 * Generates document names using the active ORM query connection.
 * Passing the connection per call keeps counters inside the caller's transaction.
 */
export class NamingSeriesService {
  async generateName(
    db: Queryable,
    meta: DocTypeDefinition,
    doc: Document,
    now: Date,
  ): Promise<string> {
    switch (meta.naming_rule) {
      case "field": {
        const field = meta.naming_field;
        if (!field) {
          throw new ValidationError(`DocType "${meta.name}": naming_field is required`);
        }
        const value = doc.get(field);
        if (typeof value !== "string" || !value.trim()) {
          throw new ValidationError(
            `DocType "${meta.name}": field "${field}" is required for naming`,
          );
        }
        return value.trim();
      }
      case "hash":
        return generateHash(10);
      case "series":
        if (!meta.naming_series) {
          throw new ValidationError(`DocType "${meta.name}": naming_series is required`);
        }
        return this.nextSeries(db, meta.naming_series, now);
      case "autoincrement":
        return this.nextCounter(db, `__AUTO__:${meta.name}`);
    }
  }

  private async nextSeries(db: Queryable, pattern: string, now: Date): Promise<string> {
    const match = pattern.match(/^(.*?)(#+)$/);
    if (!match) throw new ValidationError(`Invalid naming series: ${pattern}`);

    const template = match[1];
    const hashes = match[2];
    if (template === undefined || hashes === undefined) {
      throw new ValidationError(`Invalid naming series: ${pattern}`);
    }

    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now).reduce<Record<string, string>>((result, part) => {
      if (part.type !== "literal") result[part.type] = part.value;
      return result;
    }, {});

    const yearValue = parts.year;
    const monthValue = parts.month;
    const dayValue = parts.day;
    if (!yearValue || !monthValue || !dayValue) {
      throw new Error("Failed to resolve date for naming series");
    }

    const year = Number(yearValue);
    const month = Number(monthValue);
    const financialYear = month >= 4 ? year : year - 1;
    const financialMonth = month >= 4 ? month - 3 : month + 9;
    const tokens: Record<string, string> = {
      YYYY: String(year),
      YY: String(year).slice(-2),
      MM: monthValue,
      DD: dayValue,
      FYY: String(financialYear).slice(-2),
      FMM: String(financialMonth).padStart(2, "0"),
    };
    const prefix = template.replace(/FYY|FMM|YYYY|YY|MM|DD/g, (token) => tokens[token]!);
    const counter = await this.increment(db, prefix);
    return prefix + String(counter).padStart(hashes.length, "0");
  }

  private async nextCounter(db: Queryable, key: string): Promise<string> {
    const counter = await this.increment(db, key);
    return String(counter);
  }

  private async increment(db: Queryable, key: string): Promise<string | number> {
    await db.execute(
      "CREATE TABLE IF NOT EXISTS nodra_series (name TEXT PRIMARY KEY, counter BIGINT NOT NULL DEFAULT 0)",
    );
    const rows = await db.query<{ counter: string | number }>(
      `INSERT INTO nodra_series (name, counter)
       VALUES ($1, 1)
       ON CONFLICT (name)
       DO UPDATE SET counter = nodra_series.counter + 1
       RETURNING counter`,
      [key],
    );
    if (!rows[0]) throw new Error(`Failed to generate naming counter for "${key}"`);
    return rows[0].counter;
  }
}
