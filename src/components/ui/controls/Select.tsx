import React, { useState, useRef, useEffect, useCallback } from 'react';

export interface SelectOption<T = string> {
  value: T;
  label: string;
  disabled?: boolean;
  description?: string;
}

export interface SelectProps<T = string> {
  id: string;
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  error?: string;
  helpText?: string;
  placeholder?: string;
  className?: string;
  'aria-describedby'?: string;
}

export function Select<T = string>({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
  error,
  helpText,
  placeholder = 'Select an option...',
  className = '',
  'aria-describedby': ariaDescribedBy,
}: SelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const selectRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selectedOption = options.find(option => option.value === value);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (selectRef.current && !selectRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Focus management
  useEffect(() => {
    if (isOpen && listRef.current && focusedIndex >= 0) {
      const focusedElement = listRef.current.children[focusedIndex] as HTMLElement;
      if (focusedElement) {
        focusedElement.focus();
      }
    }
  }, [isOpen, focusedIndex]);

  const handleToggle = useCallback(() => {
    if (!disabled) {
      setIsOpen(!isOpen);
      setFocusedIndex(selectedOption ? options.indexOf(selectedOption) : 0);
    }
  }, [disabled, isOpen, selectedOption, options]);

  const handleSelect = useCallback((option: SelectOption<T>) => {
    if (!option.disabled) {
      onChange(option.value);
      setIsOpen(false);
      setFocusedIndex(-1);
    }
  }, [onChange]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (isOpen && focusedIndex >= 0) {
          handleSelect(options[focusedIndex]);
        } else {
          handleToggle();
        }
        break;

      case 'ArrowDown':
        event.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
          setFocusedIndex(selectedOption ? options.indexOf(selectedOption) : 0);
        } else {
          setFocusedIndex(prev =>
            prev < options.length - 1 ? prev + 1 : prev
          );
        }
        break;

      case 'ArrowUp':
        event.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
          setFocusedIndex(selectedOption ? options.indexOf(selectedOption) : 0);
        } else {
          setFocusedIndex(prev => prev > 0 ? prev - 1 : prev);
        }
        break;

      case 'Escape':
        setIsOpen(false);
        setFocusedIndex(-1);
        break;

      case 'Tab':
        setIsOpen(false);
        setFocusedIndex(-1);
        break;
    }
  }, [isOpen, focusedIndex, options, selectedOption, handleToggle, handleSelect]);

  const errorId = error ? `${id}-error` : undefined;
  const helpId = helpText ? `${id}-help` : undefined;
  const describedBy = [ariaDescribedBy, errorId, helpId].filter(Boolean).join(' ') || undefined;
  const listboxId = `${id}-listbox`;

  return (
    <div className={`select ${className} ${error ? 'has-error' : ''} ${disabled ? 'disabled' : ''}`}>
      <label htmlFor={id} className="select__label">
        {label}
      </label>

      <div ref={selectRef} className="select__wrapper">
        <button
          id={id}
          type="button"
          className={`select__trigger ${isOpen ? 'open' : ''}`}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-describedby={describedBy}
          aria-invalid={error ? 'true' : 'false'}
          aria-owns={isOpen ? listboxId : undefined}
        >
          <span className="select__value">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <span className="select__arrow" aria-hidden="true">
            ▼
          </span>
        </button>

        {isOpen && (
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            className="select__dropdown"
            aria-labelledby={id}
          >
            {options.map((option, index) => (
              <li
                key={String(option.value)}
                role="option"
                className={`select__option ${
                  option.value === value ? 'selected' : ''
                } ${
                  index === focusedIndex ? 'focused' : ''
                } ${
                  option.disabled ? 'disabled' : ''
                }`}
                onClick={() => handleSelect(option)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    handleSelect(option);
                  }
                }}
                aria-selected={option.value === value}
                aria-disabled={option.disabled}
                tabIndex={-1}
              >
                <span className="select__option-label">{option.label}</span>
                {option.description && (
                  <span className="select__option-description">
                    {option.description}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <div id={errorId} className="select__error" role="alert">
          {error}
        </div>
      )}

      {helpText && !error && (
        <div id={helpId} className="select__help">
          {helpText}
        </div>
      )}
    </div>
  );
}

export default Select;