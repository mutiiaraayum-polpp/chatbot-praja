const SENSITIVE_KEY_PATTERN =
  /(api[_-]?key|password|secret|token|authorization|cookie|session)/i;

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = "[REDACTED]";
    } else if (typeof value === "string" && value.length > 240) {
      cleaned[key] = `${value.slice(0, 240)}...[truncated]`;
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export const safeLogger = {
  info(event: string, meta?: Record<string, unknown>): void {
    const payload = sanitizeMeta(meta);
    console.info(JSON.stringify({ level: "info", event, ts: new Date().toISOString(), ...payload }));
  },
  warn(event: string, meta?: Record<string, unknown>): void {
    const payload = sanitizeMeta(meta);
    console.warn(JSON.stringify({ level: "warn", event, ts: new Date().toISOString(), ...payload }));
  },
  error(event: string, meta?: Record<string, unknown>): void {
    const payload = sanitizeMeta(meta);
    console.error(JSON.stringify({ level: "error", event, ts: new Date().toISOString(), ...payload }));
  },
};
