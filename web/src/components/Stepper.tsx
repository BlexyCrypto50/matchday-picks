export function Stepper({ value, onChange, label, disabled }: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" disabled={disabled || value <= 0} onClick={() => onChange(value - 1)} aria-label={`less for ${label}`}>
        −
      </button>
      <span className="num stepper-value" aria-live="polite">{value}</span>
      <button type="button" disabled={disabled || value >= 20} onClick={() => onChange(value + 1)} aria-label={`more for ${label}`}>
        +
      </button>
    </div>
  );
}
