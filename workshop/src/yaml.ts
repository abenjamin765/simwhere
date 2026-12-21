function parseScalar(raw: string): unknown {
  const value = raw.trim();
  if (value === "null" || value === "~" || value === "") return value === "" ? "" : null;
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "[]") return [];
  if (/^-?\d+$/.test(value)) return Number(value);
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function needsQuotes(value: string): boolean {
  return (
    value === "" ||
    value === "null" ||
    value === "true" ||
    value === "false" ||
    value.includes(":") ||
    value.includes("#") ||
    value.includes("'") ||
    value.includes('"') ||
    /^\s|\s$/.test(value) ||
    /^[-?:,[\]{}&*!|>'"%@`]/.test(value) ||
    /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)
  );
}

function dumpScalar(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (typeof value !== "string") {
    throw new Error(`Cannot serialize scalar of type ${typeof value}`);
  }
  if (needsQuotes(value)) return JSON.stringify(value);
  return value;
}

export function parseYaml(source: string): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "" || line.trim().startsWith("#")) {
      i += 1;
      continue;
    }
    const match = line.match(/^([A-Za-z0-9_]+):(.*)$/);
    if (!match) {
      throw new Error(`Unsupported YAML line: ${line}`);
    }
    const key = match[1];
    const rest = match[2].trim();
    if (rest === "") {
      const items: unknown[] = [];
      i += 1;
      while (i < lines.length && /^\s+-\s+/.test(lines[i])) {
        items.push(parseScalar(lines[i].replace(/^\s+-\s+/, "")));
        i += 1;
      }
      data[key] = items;
      continue;
    }
    data[key] = parseScalar(rest);
    i += 1;
  }
  return data;
}

export function dumpYaml(data: Record<string, unknown>, keyOrder: string[]): string {
  const keys = [
    ...keyOrder.filter((key) => key in data),
    ...Object.keys(data).filter((key) => !keyOrder.includes(key)),
  ];
  const lines: string[] = [];
  for (const key of keys) {
    const value = data[key];
    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${key}: []`);
      } else {
        lines.push(`${key}:`);
        for (const item of value) {
          lines.push(`  - ${dumpScalar(item)}`);
        }
      }
      continue;
    }
    lines.push(`${key}: ${dumpScalar(value)}`);
  }
  return `${lines.join("\n")}\n`;
}
