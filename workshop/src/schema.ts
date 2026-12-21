import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { RecordKind } from "./types.ts";

interface Schema {
  required?: string[];
  additionalProperties?: boolean;
  properties?: Record<string, SchemaProp>;
  allOf?: Schema[];
  if?: Schema;
  then?: Schema;
}

interface SchemaProp {
  type?: string | string[];
  enum?: unknown[];
  const?: unknown;
  not?: { const?: unknown };
  pattern?: string;
  minLength?: number;
  minItems?: number;
  minimum?: number;
  items?: SchemaProp;
}

export function loadSchemas(schemaRoot: string): Record<RecordKind, Schema> {
  const kinds: RecordKind[] = [
    "project",
    "issue",
    "contributor",
    "note",
    "evidence",
    "review",
  ];
  const schemas = {} as Record<RecordKind, Schema>;
  for (const kind of kinds) {
    schemas[kind] = JSON.parse(
      readFileSync(join(schemaRoot, `${kind}.schema.json`), "utf8"),
    ) as Schema;
  }
  return schemas;
}

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "boolean") return "boolean";
  return typeof value;
}

function matchesType(value: unknown, expected: string | string[] | undefined): boolean {
  if (!expected) return true;
  const actual = typeOf(value);
  const options = Array.isArray(expected) ? expected : [expected];
  if (actual === "number" && options.includes("integer") && Number.isInteger(value)) {
    return true;
  }
  return options.includes(actual);
}

function validateProp(path: string, value: unknown, schema: SchemaProp, errors: string[]): void {
  if (!matchesType(value, schema.type)) {
    errors.push(`${path} has type ${typeOf(value)}, expected ${JSON.stringify(schema.type)}`);
    return;
  }
  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${path} must equal ${JSON.stringify(schema.const)}`);
  }
  if (schema.not?.const !== undefined && value === schema.not.const) {
    errors.push(`${path} must not equal ${JSON.stringify(schema.not.const)}`);
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${path} must be one of ${schema.enum.join(", ")}`);
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${path} is shorter than ${schema.minLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${path} does not match ${schema.pattern}`);
    }
  }
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${path} is less than ${schema.minimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${path} needs at least ${schema.minItems} item(s)`);
    }
    if (schema.items) {
      value.forEach((item, index) => {
        validateProp(`${path}[${index}]`, item, schema.items as SchemaProp, errors);
      });
    }
  }
}

export function validateAgainstSchema(
  kind: RecordKind,
  data: Record<string, unknown>,
  schema: Schema,
): string[] {
  const errors: string[] = [];
  for (const key of schema.required ?? []) {
    if (!(key in data)) errors.push(`${kind} is missing required field ${key}`);
  }
  if (schema.additionalProperties === false) {
    for (const key of Object.keys(data)) {
      if (!schema.properties || !(key in schema.properties)) {
        errors.push(`${kind} has unknown field ${key}`);
      }
    }
  }
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    if (key in data && data[key] !== undefined) {
      validateProp(`${kind}.${key}`, data[key], prop, errors);
    }
  }
  for (const clause of schema.allOf ?? []) {
    if (clause.if && clause.then && matchesIf(data, clause.if)) {
      errors.push(...validateAgainstSchema(kind, data, clause.then));
    } else if (!clause.if) {
      errors.push(...validateAgainstSchema(kind, data, clause));
    }
  }
  return errors;
}

function matchesIf(data: Record<string, unknown>, schema: Schema): boolean {
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    const value = data[key];
    if (prop.const !== undefined && value !== prop.const) return false;
    if (prop.not?.const !== undefined && value === prop.not.const) return false;
  }
  return true;
}
