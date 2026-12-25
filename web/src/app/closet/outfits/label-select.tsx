import type { Label, Language } from "./labels";

export function LabelSelect<T extends string>({ label, value, values, labels, language, onChange }: { label: string; value: T; values: readonly T[]; labels: Record<T, Label>; language: Language; onChange: (value: T) => void }) {
  return <label>{label}<select className="form-input" value={value} onChange={(e) => onChange(e.target.value as T)}>{values.map((option) => <option key={option} value={option}>{labels[option][language]}</option>)}</select></label>;
}
