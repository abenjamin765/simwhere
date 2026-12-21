import type { ErrorCode, Result } from "./types.ts";

export function ok<T>(data: T, warnings: string[] = []): Result<T> {
  return { ok: true, data, warnings };
}

export function err(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
): Result<never> {
  return { ok: false, error: { code, message, details } };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
