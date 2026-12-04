import { z } from 'zod';

// ---- field builders: ONE definition drives the UI form AND the server-side validation ----
const base = (type, name, label, extra = {}) => ({ type, name, label, ...extra });
export const num = (name, label, o = {}) => base('number', name, label, o);
export const text = (name, label, o = {}) => base('text', name, label, o);
export const pass = (name, label, o = {}) => base('password', name, label, o);
export const area = (name, label, o = {}) => base('textarea', name, label, o);
export const bool = (name, label, def = false, o = {}) => base('boolean', name, label, { default: def, ...o });
export const color = (name, label, def, o = {}) => base('color', name, label, { default: def, ...o });
export const sel = (name, label, choices, def, o = {}) =>
  base('select', name, label, {
    choices: choices.map((c) => (typeof c === 'string' ? { value: c, label: c } : { value: c[0], label: c[1] })),
    default: def,
    ...o,
  });

const blankToUndefined = (v) => (v === '' || v === null ? undefined : v);

function fieldSchema(f) {
  let s;
  switch (f.type) {
    case 'number': {
      s = z.coerce.number({ invalid_type_error: `${f.label} must be a number` });
      if (f.min !== undefined) s = s.min(f.min, `${f.label} must be at least ${f.min}`);
      if (f.max !== undefined) s = s.max(f.max, `${f.label} must be at most ${f.max}`);
      break;
    }
    case 'select':
      s = z.enum(f.choices.map((c) => c.value));
      break;
    case 'boolean':
      s = z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);
      break;
    case 'color':
      s = z.string().regex(/^#[0-9a-fA-F]{6}$/, `${f.label} must be a hex colour like #1a2b3c`);
      break;
    default:
      s = z.string().max(f.maxLength ?? 1000);
  }
  return z.preprocess(blankToUndefined, s.optional());
}

/** Builds the zod schema for a tool's options. Unknown keys are dropped. */
export function buildOptionsSchema(fields = []) {
  return z.object(Object.fromEntries(fields.map((f) => [f.name, fieldSchema(f)])));
}

/** What the browser needs (no server internals). */
export const publicField = (f) => f;
