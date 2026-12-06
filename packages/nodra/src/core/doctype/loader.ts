/**
 * Nodra Framework - DocType Loader
 *
 * Loads DocType definitions from JSON files on disk, parses them via
 * parseDocType, injects standard fields, and provides utilities for
 * resolving DocType file paths by convention.
 */

import { readFile, readdir } from "node:fs/promises";
import { readdirSync } from "node:fs";
import path from "node:path";
import { NotFoundError, ValidationError } from "../errors";
import { parseDocType, injectStandardFields } from "./schema";
import type { DocTypeDefinition, FieldDefinition } from "./schema";

//added for extension on 06-12-2026
export interface DocTypeExtension {
  doctype: string;
  fields: FieldDefinition[];
  filePath: string;
}

export interface LoadedDocTypeDirectory {
  doctypes: DocTypeDefinition[];
  extensions: DocTypeExtension[];
}
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Convert a DocType name to snake_case for file lookup.
 * "Sales Invoice" -> "sales_invoice", "Todo" -> "todo", "Note Item" -> "note_item"
 */
function toSnakeCase(name: string): string {
  return name
    .replace(/\s+/g, "_") // spaces to underscores
    .replace(/([a-z])([A-Z])/g, "$1_$2") // camelCase boundaries
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2") // consecutive caps
    .toLowerCase();
}

/**
 * Recursively find all *.json files in a directory.
 */
async function findJsonFiles(dirPath: string): Promise<string[]> {
  const results: string[] = [];

  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = await findJsonFiles(fullPath);
      results.push(...nested);
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Recursively find all *.json files in a directory (synchronous).
 */
function findJsonFilesSync(dirPath: string): string[] {
  const results: string[] = [];

  let entries;
  try {
    entries = readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = findJsonFilesSync(fullPath);
      results.push(...nested);
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      results.push(fullPath);
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

// Directory structure for DocTypes and extensions:
export async function loadDocTypeDirectory(
  dirPath: string,
): Promise<LoadedDocTypeDirectory> {
  const jsonFiles = await findJsonFiles(dirPath);

  const doctypes: DocTypeDefinition[] = [];
  const extensions: DocTypeExtension[] = [];

  for (const filePath of jsonFiles) {
    try {
      const content = await readFile(filePath, "utf-8");
      const raw: unknown = JSON.parse(content);

      if (
        typeof raw === "object" &&
        raw !== null &&
        !Array.isArray(raw) &&
        (raw as Record<string, unknown>).extension === true
      ) {
        const extension = raw as Record<string, unknown>;
        const target = extension.doctype;

        if (typeof target !== "string" || !target.trim()) {
          throw new ValidationError(
            `Extension in ${filePath}: "doctype" is required`,
          );
        }

        if (!Array.isArray(extension.fields) || extension.fields.length === 0) {
          throw new ValidationError(
            `Extension for "${target}": "fields" must be a non-empty array`,
          );
        }

        // Reuse the existing schema parser to validate field definitions.
        const validated = parseDocType({
          name: target,
          module: "Extension",
          fields: extension.fields,
        });

        extensions.push({
          doctype: target,
          fields: validated.fields,
          filePath,
        });

        continue;
      }

      doctypes.push(parseDocType(raw));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`Skipping ${filePath}: ${message}`);
    }
  }

  return { doctypes, extensions };
}

// extension merger
export function applyDocTypeExtensions(
  doctypes: DocTypeDefinition[],
  extensions: DocTypeExtension[],
): DocTypeDefinition[] {
  const doctypeMap = new Map(
    doctypes.map((doctype) => [doctype.name, doctype]),
  );

  for (const extension of extensions) {
    const target = doctypeMap.get(extension.doctype);

    if (!target) {
      throw new ValidationError(
        `Extension target DocType "${extension.doctype}" not found (${extension.filePath})`,
      );
    }

    const existingFields = new Set(
      target.fields.map((field) => field.fieldname),
    );

    for (const field of extension.fields) {
      if (existingFields.has(field.fieldname)) {
        throw new ValidationError(
          `Cannot extend "${extension.doctype}": field "${field.fieldname}" already exists (${extension.filePath})`,
        );
      }

      existingFields.add(field.fieldname);
    }

    doctypeMap.set(extension.doctype, {
      ...target,
      fields: [...target.fields, ...extension.fields],
    });
  }

  return Array.from(doctypeMap.values());
}

/**
 * Load a single DocType definition from a JSON file.
 *
 * Reads the file, parses JSON, validates via `parseDocType`,
 * then injects standard fields.
 *
 * @throws {NotFoundError} If the file does not exist
 * @throws {ValidationError} If the JSON is malformed or fails DocType validation
 */
export async function loadDocTypeFromFile(
  filePath: string,
): Promise<DocTypeDefinition> {
  // Check file existence
  let content: string;
  try {
    content = await readFile(filePath, "utf-8");
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      "code" in err &&
      (err as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      throw new NotFoundError("DocType", filePath);
    }
    throw err;
  }

  // Parse JSON
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch {
    throw new ValidationError(`Invalid JSON in file: ${filePath}`);
  }

  // Validate and parse DocType definition (may throw ValidationError)
  const doctype = parseDocType(raw);

  // Inject standard fields
  return injectStandardFields(doctype);
}

/**
 * Load all DocType definitions from a directory (recursively).
 *
 * Scans for *.json files, attempts to load each one. Files that
 * fail validation are skipped with a console warning.
 *
 * @returns Array of successfully loaded DocTypeDefinitions
 */
export async function loadDocTypesFromDirectory(
  dirPath: string,
): Promise<DocTypeDefinition[]> {
  const jsonFiles = await findJsonFiles(dirPath);
  const doctypes: DocTypeDefinition[] = [];

  for (const filePath of jsonFiles) {
    try {
      const doctype = await loadDocTypeFromFile(filePath);
      doctypes.push(doctype);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`Skipping ${filePath}: ${message}`);
    }
  }

  return doctypes;
}

/**
 * Resolve the file path for a DocType by name.
 *
 * Searches recursively in each base path for `<snake_case_name>.json`.
 * Returns the first match found, or undefined if not found.
 */
export function resolveDocTypePath(
  basePaths: string[],
  doctypeName: string,
): string | undefined {
  const snakeName = toSnakeCase(doctypeName);
  const targetFilename = `${snakeName}.json`;

  for (const basePath of basePaths) {
    const jsonFiles = findJsonFilesSync(basePath);
    for (const filePath of jsonFiles) {
      if (path.basename(filePath) === targetFilename) {
        return filePath;
      }
    }
  }

  return undefined;
}
