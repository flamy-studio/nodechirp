// SPDX-License-Identifier: Apache-2.0
type LogContext = Record<string, unknown>;
function safeError(err: unknown) {
  if (!err) return undefined;
  const e = err as {name?: string; code?: string | number; issues?: Array<{path?:unknown[]}>};
  const fields = e.name === 'ZodError' && Array.isArray(e.issues) ? e.issues.slice(0,20).map(i => (i.path ?? []).map(String).join('.')) : undefined;
  return {fields, name: typeof e.name === 'string' && /^[a-zA-Z0-9_]+$/.test(e.name) ? e.name : 'Error', code: typeof e.code === 'number' || (typeof e.code === 'string' && /^[A-Z_0-9]+$/.test(e.code)) ? e.code : undefined};
}
function write(level: string, msg: string, context?: LogContext, err?: unknown) {
  const line = JSON.stringify({ts: new Date().toISOString(), level, service: 'nodechirp-core', msg, context, err: safeError(err)});
  if (level === 'ERROR') console.error(line); else console.log(line);
}
export function initLogger() { write('INFO', 'Logger initialized'); }
export function createLogger(component: string) {
  return {
    info: (msg: string, context?: LogContext) => write('INFO', msg, {component,...context}),
    warn: (msg: string, context?: LogContext, err?: unknown) => write('WARN', msg, {component,...context}, err),
    error: (msg: string, context?: LogContext, err?: unknown) => write('ERROR', msg, {component,...context}, err),
  };
}
