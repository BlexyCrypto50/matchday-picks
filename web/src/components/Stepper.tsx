import { useRef } from "react";

export function Stepper({ value, onChange, label, disabled }: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  disabled?: boolean;
}) {
  // remember which way the number moved so it can roll up or down
  const dir = useRef<"up" | "down">("up");
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" disabled={disabled || value <= 0} onClick={() => { dir.current = "down"; onChange(value - 1); }} aria-label={`less for ${label}`}>
        −
      </button>
      <span className="num stepper-value" aria-live="polite">
        <span key={value} className={`roll roll-${dir.current}`}>{value}</span>
      </span>
      <button type="button" disabled={disabled || value >= 20} onClick={() => { dir.current = "up"; onChange(value + 1); }} aria-label={`more for ${label}`}>
        +
      </button>
    </div>
  );
}
