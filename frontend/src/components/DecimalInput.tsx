import { useEffect, useState } from 'react';
import { parseDecimalInput } from '../utils/formatters';

interface DecimalInputProps {
  id: string;
  value: number | null;
  onChangeValue: (val: number | null) => void;
  placeholder?: string;
  className?: string;
  allowNegative?: boolean;
  ariaLabel?: string;
}

/**
 * Text-based decimal input that accepts both "1,5" and "1.5" and stores a number | null.
 */
export function DecimalInput({
  id,
  value,
  onChangeValue,
  placeholder,
  className,
  ariaLabel,
}: DecimalInputProps) {
  const [text, setText] = useState<string>(value === null ? '' : String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(value === null ? '' : String(value));
    }
  }, [value, focused]);

  const handleChange = (raw: string) => {
    // Allow digits, comma, dot, and optional leading minus
    if (raw !== '' && !/^-?[0-9]*[.,]?[0-9]*$/.test(raw)) {
      return;
    }
    setText(raw);
    if (raw.trim() === '') {
      onChangeValue(null);
      return;
    }
    const parsed = parseDecimalInput(raw);
    if (parsed !== null) {
      onChangeValue(parsed);
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseDecimalInput(text);
        setText(parsed === null ? '' : String(parsed));
      }}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
    />
  );
}
