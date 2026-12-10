/**
 * Migrate command - sync DocTypes to the database schema.
 */

import type { Pool } from "pg";
import type { Command } from "./types";
import {
  loadDocTypesFromDirectory,
  loadDocTypeDirectory,
  applyDocTypeExtensions,
} from "../core/doctype/loader";
import { injectStandardFields } from "../core/doctype/schema";
import type { DocTypeDefinition } from "../core/doctype/schema";
import { toTableName } from "../core/doctype/naming";
import { MetadataSync } from "../database/metadata-sync";
import { SchemaSync } from "../database/schema-sync";
import type { ColumnInfo } from "../database/schema-sync";
import {
  MigrationHistory,
  hashDocTypeDefinition,
} from "../database/migration-history";
import path from "node:path";
import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { isDataField } from "../core/doctype/field-types";

export class MigrateCommand implements Command {
  name = "migrate";
  description = "Sync DocType definitions to database schema";

  private readonly schemaSync: SchemaSync;
  private readonly metadataSync: MetadataSync;
  private readonly history: MigrationHistory;

  constructor(private readonly pool: Pool) {
    this.schemaSync = new SchemaSync();
    this.metadataSync = new MetadataSync(pool);
    this.history = new MigrationHistory(pool);
  }

  private parseArgs(args: string[]): {
    verbose: boolean;
    doctypeDir?: string;
  } {
    const options: { verbose: boolean; doctypeDir?: string } = {
      verbose: false,
    };

    for (const arg of args) {
      if (arg.startsWith("--doctype-dir=")) {
        options.doctypeDir = arg.slice("--doctype-dir=".length);
      } else if (arg === "--verbose") {
        options.verbose = true;
      }
    }

    return options;
  }

  private async getExistingColumns(tableName: string): Promise<ColumnInfo[]> {
    const result = await this.pool.query<ColumnInfo>(
      `
      SELECT
        c.column_name,
        c.data_type,
        c.is_nullable,
        c.column_default,
        EXISTS (
          SELECT 1
          FROM pg_index i
          JOIN pg_class t ON t.oid = i.indrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          JOIN pg_attribute a ON a.attrelid = t.oid
            AND a.attnum = i.indkey[0]
          WHERE n.nspname = c.table_schema
            AND t.relname = c.table_name
            AND a.attname = c.column_name
            AND i.indisunique
            AND i.indisvalid
            AND i.indpred IS NULL
            AND i.indexprs IS NULL
            AND i.indnkeyatts = 1
        ) AS is_unique
        , EXISTS (
          SELECT 1
          FROM pg_index i
          JOIN pg_class t ON t.oid = i.indrelid
          JOIN pg_namespace n ON n.oid = t.relnamespace
          JOIN pg_attribute a ON a.attrelid = t.oid
            AND a.attnum = i.indkey[0]
          WHERE n.nspname = c.table_schema
            AND t.relname = c.table_name
            AND a.attname = c.column_name
            AND i.indisprimary
            AND i.indisvalid
            AND i.indnkeyatts = 1
        ) AS is_primary_key
      FROM information_schema.columns c
      WHERE c.table_schema = current_schema()
        AND c.table_name = $1
      ORDER BY c.ordinal_position
    `,
      [tableName],
    );

    return result.rows;
  }

  private async getPrimaryKeyColumns(tableName: string): Promise<string[]> {
    const result = await this.pool.query<{ column_name: string }>(
      `
        SELECT a.attname AS column_name
        FROM pg_constraint con
        JOIN pg_class t ON t.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        CROSS JOIN LATERAL unnest(con.conkey) WITH ORDINALITY AS key(attnum, ord)
        JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = key.attnum
        WHERE con.contype = 'p'
          AND n.nspname = current_schema()
          AND t.relname = $1
        ORDER BY key.ord
      `,
      [tableName],
    );

    return result.rows.map((row) => row.column_name);
  }

  /** Validate data before upgrading an existing table to name as its primary key. */
  private async assertNamePrimaryKeyCanBeAdded(
    tableName: string,
    existingColumns: ColumnInfo[],
  ): Promise<void> {
    const primaryKeyColumns = await this.getPrimaryKeyColumns(tableName);

    if (primaryKeyColumns.length > 0) {
      if (primaryKeyColumns.length === 1 && primaryKeyColumns[0] === "name") {
        return;
      }

      throw new Error(
        `Cannot migrate ${tableName}: existing primary key is ` +
          `(${primaryKeyColumns.join(", ")}); expected a single-column primary key on name.`,
      );
    }

    const hasNameColumn = existingColumns.some(
      (column) => column.column_name === "name",
    );

    if (!hasNameColumn) {
      const count = await this.pool.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM ${tableName}`,
      );
      if (Number(count.rows[0]?.count ?? 0) > 0) {
        throw new Error(
          `Cannot migrate ${tableName}: it has rows but no name column. ` +
            "Add and populate unique, non-null names before retrying.",
        );
      }
      return;
    }

    const integrity = await this.pool.query<{
      has_null_name: boolean;
      has_duplicate_name: boolean;
    }>(
      `
        SELECT
          EXISTS (SELECT 1 FROM ${tableName} WHERE name IS NULL) AS has_null_name,
          EXISTS (
            SELECT name FROM ${tableName}
            GROUP BY name HAVING COUNT(*) > 1
          ) AS has_duplicate_name
      `,
    );
    const row = integrity.rows[0];

    if (row?.has_null_name || row?.has_duplicate_name) {
      const problems = [
        row.has_null_name ? "NULL names" : undefined,
        row.has_duplicate_name ? "duplicate names" : undefined,
      ].filter(Boolean);
      throw new Error(
        `Cannot migrate ${tableName}: found ${problems.join(" and ")}. ` +
          "Resolve these rows and rerun the migration.",
      );
    }
  }

  private async tableExists(tableName: string): Promise<boolean> {
    const result = await this.pool.query<{ exists: boolean }>(
      `
        SELECT EXISTS (
          SELECT 1
          FROM information_schema.tables
          WHERE table_schema = current_schema()
            AND table_name = $1
        ) AS exists
      `,
      [tableName],
    );

    return result.rows[0]?.exists === true;
  }

  private async dirExists(dir: string): Promise<boolean> {
    try {
      await access(dir);
      return true;
    } catch {
      return false;
    }
  }

  private async loadCoreDocTypes(
    verbose: boolean,
  ): Promise<DocTypeDefinition[]> {
    const coreDir = fileURLToPath(
      new URL("../../doctypes/core", import.meta.url),
    );

    if (!(await this.dirExists(coreDir))) {
      console.warn(`Core DocType directory not found, skipping: ${coreDir}`);
      return [];
    }

    if (verbose) {
      console.log(`Loading core DocTypes from: ${coreDir}`);
    }

    return loadDocTypesFromDirectory(coreDir);
  }

  private mergeDocTypes(
    core: DocTypeDefinition[],
    app: DocTypeDefinition[],
  ): DocTypeDefinition[] {
    const seen = new Set<string>();

    for (const doctype of [...core, ...app]) {
      if (seen.has(doctype.name)) {
        throw new Error(
          `Duplicate DocType name "${doctype.name}". ` +
            "App DocTypes cannot reuse the name of a core DocType.",
        );
      }

      seen.add(doctype.name);
    }

    return [...core, ...app];
  }

  /**
   * Comments
   */
  private async syncColumnComment(
    tableName: string,
    columnName: string,
    description: string,
  ): Promise<void> {
    const quoteIdentifier = (value: string) => `"${value.replace(/"/g, '""')}"`;

    const escapedDescription = description.replace(/'/g, "''");

    await this.pool.query(
      `COMMENT ON COLUMN ${quoteIdentifier(tableName)}.${quoteIdentifier(columnName)} IS '${escapedDescription}'`,
    );
  }

  /**
   * Sync metadata and database schema for all loaded DocTypes.
   *
   * Virtual DocTypes sync metadata only; they do not get physical tables.
   */

  async execute(args: string[]): Promise<void> {
    const options = this.parseArgs(args);
    const doctypeDir =
      options.doctypeDir ?? path.join(process.cwd(), "doctypes");

    // Bootstrap the tables required by the migrator.
    await this.metadataSync.ensureTables();
    await this.history.ensureTable();

    // Load core DocTypes before application DocTypes.
    if (options.verbose) {
      console.log(`Loading app DocTypes from: ${doctypeDir}`);
    }

    const coreDoctypes = await this.loadCoreDocTypes(options.verbose);

    // Load application DocTypes and extensions separately.
    const appFiles = await loadDocTypeDirectory(doctypeDir);
    const appDoctypes = appFiles.doctypes;

    // Merge core and application base DocTypes.
    const baseDoctypes = this.mergeDocTypes(coreDoctypes, appDoctypes);

    // Apply application extensions before migration.
    const doctypes = applyDocTypeExtensions(
      baseDoctypes,
      appFiles.extensions,
    ).map(injectStandardFields);

    const extensionCount = appFiles.extensions.length;

    console.log(
      `Found ${doctypes.length} DocTypes ` +
        `(${coreDoctypes.length} core, ${appDoctypes.length} app, ` +
        `${extensionCount} extension(s))`,
    );

    // Display applied extensions.
    for (const extension of appFiles.extensions) {
      console.log(
        `Applied extension: ${extension.doctype} ` +
          `(${extension.fields.length} field(s))`,
      );
    }

    if (doctypes.length === 0) {
      console.log("No DocTypes found. Nothing to migrate.");
      return;
    }

    // Temporary development setting: process every DocType.
    const force = true;

    // Migration counters.
    let metadataCount = 0;
    let createCount = 0;
    let alterCount = 0;
    let indexCount = 0;
    let skippedCount = 0;

    for (const doctype of doctypes) {
      const tableName = toTableName(doctype.name);
      const definitionHash = hashDocTypeDefinition(doctype);

      if (options.verbose) {
        console.log(`\nSyncing DocType: ${doctype.name}`);
      }

      // Skip unchanged definitions when force is disabled.
      if (!force) {
        const appliedHash = await this.history.getAppliedHash(doctype.name);

        if (appliedHash === definitionHash) {
          if (options.verbose) {
            console.log(`Skipping ${doctype.name} (unchanged)`);
          }

          skippedCount++;
          continue;
        }
      }

      // Sync DocType metadata.
      if (options.verbose) {
        console.log(`Syncing metadata: ${doctype.name}`);
      }

      await this.metadataSync.sync(doctype);
      metadataCount++;

      // Virtual DocTypes sync metadata only.
      if (doctype.is_virtual) {
        if (options.verbose) {
          console.log(
            `Skipping physical table for virtual DocType: ${doctype.name}`,
          );
        }
      } else {
        // Check whether the physical table exists.
        const exists = await this.tableExists(tableName);

        if (!exists) {
          // Create a new physical table.
          if (options.verbose) {
            console.log(`Creating table: ${tableName}`);
          }

          const createTableSql = this.schemaSync.generateCreateTable(doctype);

          if (createTableSql) {
            await this.pool.query(createTableSql);
            createCount++;
          }
        } else {
          // Alter an existing physical table.
          if (options.verbose) {
            console.log(`Checking table: ${tableName}`);
          }

          const existingColumns = await this.getExistingColumns(tableName);

          await this.assertNamePrimaryKeyCanBeAdded(
            tableName,
            existingColumns,
          );

          const alterStatements = this.schemaSync.generateAlterTable(
            doctype,
            existingColumns,
          );

          if (alterStatements.length > 0 && options.verbose) {
            console.log(
              `Altering table: ${tableName} ` +
                `(${alterStatements.length} columns)`,
            );
          }

          for (const alterSql of alterStatements) {
            await this.pool.query(alterSql);
            alterCount++;
          }
        }

        // Sync column comments.
        for (const field of doctype.fields) {
          if (!field.description || !isDataField(field.fieldtype)) {
            continue;
          }

          await this.syncColumnComment(
            tableName,
            field.fieldname,
            field.description,
          );
        }

        // Ensure indexes exist.
        for (const indexSql of this.schemaSync.generateIndexes(doctype)) {
          await this.pool.query(indexSql);
          indexCount++;
        }
      }

      // Record successful migration.
      await this.history.record(doctype.name, definitionHash);
    }

    // Migration summary.
    console.log("\nMigration complete:");
    console.log(`  - DocTypes synced: ${metadataCount}`);
    console.log(`  - Extensions applied: ${extensionCount}`);
    console.log(`  - Tables created: ${createCount}`);
    console.log(`  - Columns added: ${alterCount}`);
    console.log(`  - Indexes created: ${indexCount}`);
    console.log(`  - Unchanged (skipped): ${skippedCount}`);
  }
}
