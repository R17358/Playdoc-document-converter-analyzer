import { isVisible } from '../lib/options.js';

function Field({ f, register, errors, disabled }) {
  const err = errors[f.name]?.message;
  const common = { id: `opt-${f.name}`, disabled, 'aria-invalid': !!err, 'aria-describedby': f.help ? `help-${f.name}` : undefined };
  const rules = { required: f.required ? `${f.label} is required` : false };
  let control;
  switch (f.type) {
    case 'select':
      control = <select {...common} className="input" {...register(f.name, rules)}>{f.choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>;
      break;
    case 'boolean':
      return (
        <div>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" {...common} className="h-4 w-4 rounded border-line accent-[#1f5f4a]" {...register(f.name)} />
            <span className="font-medium">{f.label}</span>
          </label>
          {f.help && <p id={`help-${f.name}`} className="ml-6.5 mt-1 pl-6 text-xs text-muted">{f.help}</p>}
        </div>
      );
    case 'color':
      control = <input type="color" {...common} className="h-10 w-full cursor-pointer rounded-lg border border-line bg-white p-1" {...register(f.name)} />;
      break;
    case 'number':
      control = <input type="number" inputMode="decimal" {...common} min={f.min} max={f.max} step={f.step ?? 'any'} placeholder={f.placeholder} className="input" {...register(f.name, rules)} />;
      break;
    case 'password':
      control = <input type="password" autoComplete="new-password" {...common} maxLength={f.maxLength} className="input" {...register(f.name, rules)} />;
      break;
    default:
      control = <input type="text" {...common} maxLength={f.maxLength} placeholder={f.placeholder} className="input" {...register(f.name, rules)} />;
  }
  return (
    <div>
      <label htmlFor={common.id} className="label">{f.label}{f.required && <span className="text-danger" aria-hidden="true"> *</span>}</label>
      {control}
      {f.help && <p id={`help-${f.name}`} className="mt-1 text-xs text-muted">{f.help}</p>}
      {err && <p role="alert" className="mt-1 text-xs text-danger">{err}</p>}
    </div>
  );
}

export default function OptionsForm({ tool, form, disabled }) {
  const { register, watch, formState: { errors } } = form;
  const values = watch();
  const visible = tool.options.filter((f) => isVisible(f, values));
  if (!visible.length) return null;
  const main = visible.filter((f) => !f.group);
  const groups = [...new Set(visible.filter((f) => f.group).map((f) => f.group))];
  return (
    <div className="space-y-5">
      {main.length > 0 && <div className="grid gap-4 sm:grid-cols-2">{main.map((f) => (
        <div key={f.name} className={['text', 'textarea'].includes(f.type) && (f.maxLength ?? 0) > 100 ? 'sm:col-span-2' : ''}><Field f={f} register={register} errors={errors} disabled={disabled} /></div>))}</div>}
      {groups.map((g) => (
        <details key={g} className="rounded-lg border border-line bg-white" open={false}>
          <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium">{g}</summary>
          <div className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
            {visible.filter((f) => f.group === g).map((f) => <Field key={f.name} f={f} register={register} errors={errors} disabled={disabled} />)}
          </div>
        </details>
      ))}
    </div>
  );
}
