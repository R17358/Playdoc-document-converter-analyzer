/** Is this option visible given the current form values? (mirrors `showIf` in the server registry) */
export function isVisible(field, values) {
  const c = field.showIf;
  if (!c) return true;
  const v = values?.[c.field];
  if (c.equals !== undefined) return v === c.equals || String(v) === String(c.equals);
  if (c.in) return c.in.includes(v);
  if (c.empty) return v === undefined || v === null || v === '';
  return true;
}

export function defaultValues(tool, presets = {}) {
  const out = {};
  for (const f of tool.options) {
    if (presets[f.name] !== undefined) out[f.name] = f.type === 'boolean' ? presets[f.name] === 'true' || presets[f.name] === true : presets[f.name];
    else if (f.default !== undefined) out[f.name] = f.default;
    else if (f.type === 'boolean') out[f.name] = false;
    else out[f.name] = '';
  }
  return out;
}
