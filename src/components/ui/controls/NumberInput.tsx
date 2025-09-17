import React, { useState, useCallback, useEffect } from 'react';

export interface NumberInputProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  precision?: number;
  disabled?: boolean;
  error?: string;
  helpText?: string;
  className?: string;
  'aria-describedby'?: string;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  id,
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  unit,
  precision = 2,
  disabled = false,
  error,
  helpText,
  className = '',
  'aria-describedby': ariaDescribedBy,
}) => {
  const [internalValue, setInternalValue] = useState(value.toString());
  const [isFocused, setIsFocused] = useState(false);

  // Update internal value when prop value changes
  useEffect(() => {
    if (!isFocused) {
      setInternalValue(value.toFixed(precision));
    }
  }, [value, precision, isFocused]);

  const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.value;
    setInternalValue(newValue);

    const numericValue = parseFloat(newValue);
    if (!isNaN(numericValue)) {
      // Apply min/max constraints
      let constrainedValue = numericValue;
      if (min !== undefined && numericValue < min) {
        constrainedValue = min;
      }
      if (max !== undefined && numericValue > max) {
        constrainedValue = max;
      }

      onChange(constrainedValue);
    }
  }, [onChange, min, max]);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    // Format the value on blur
    const numericValue = parseFloat(internalValue);
    if (!isNaN(numericValue)) {
      let constrainedValue = numericValue;
      if (min !== undefined && numericValue < min) {
        constrainedValue = min;
      }
      if (max !== undefined && numericValue > max) {
        constrainedValue = max;
      }
      setInternalValue(constrainedValue.toFixed(precision));
      onChange(constrainedValue);
    } else {
      // Reset to original value if invalid
      setInternalValue(value.toFixed(precision));
    }
  }, [internalValue, value, min, max, precision, onChange]);

  const handleFocus = useCallback(() => {
    setIsFocused(true);
  }, []);

  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const newValue = Math.min(max ?? Infinity, value + step);
      onChange(newValue);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const newValue = Math.max(min, value - step);
      onChange(newValue);
    } else if (event.key === 'Enter') {
      handleBlur();
      event.currentTarget.blur();
    }
  }, [value, step, min, max, onChange, handleBlur]);

  const errorId = error ? `${id}-error` : undefined;
  const helpId = helpText ? `${id}-help` : undefined;
  const describedBy = [ariaDescribedBy, errorId, helpId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`number-input ${className} ${error ? 'has-error' : ''} ${disabled ? 'disabled' : ''}`}>
      <label htmlFor={id} className="number-input__label">
        {label}
        {unit && <span className="number-input__unit">({unit})</span>}
      </label>

      <div className="number-input__wrapper">
        <input
          id={id}
          type="number"
          value={internalValue}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          className="number-input__field"
          aria-describedby={describedBy}
          aria-invalid={error ? 'true' : 'false'}
        />

        {unit && (
          <span className="number-input__unit-display" aria-hidden="true">
            {unit}
          </span>
        )}
      </div>

      {error && (
        <div id={errorId} className="number-input__error" role="alert">
          {error}
        </div>
      )}

      {helpText && !error && (
        <div id={helpId} className="number-input__help">
          {helpText}
        </div>
      )}
    </div>
  );
};

export default NumberInput;