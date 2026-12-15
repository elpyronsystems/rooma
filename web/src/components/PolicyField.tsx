import type { CancellationPolicy } from "../api/types";
import { POLICY_LABEL, POLICY_TEXT } from "./policy";

export function PolicyField({ value, onChange }: { value: CancellationPolicy; onChange: (v: CancellationPolicy) => void }) {
  return (
    <div className="field">
      <label htmlFor="cancellation-policy">Cancellation policy</label>
      <select id="cancellation-policy" value={value} onChange={(e) => onChange(e.target.value as CancellationPolicy)}>
        {(Object.keys(POLICY_LABEL) as CancellationPolicy[]).map((p) => (
          <option key={p} value={p}>{POLICY_LABEL[p]}</option>
        ))}
      </select>
      <span className="field__hint">{POLICY_TEXT[value]}</span>
    </div>
  );
}
