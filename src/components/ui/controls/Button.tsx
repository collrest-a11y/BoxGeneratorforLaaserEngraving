import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  ...props
}) => {
  const baseClasses = 'button';
  const variantClasses = `button--${variant}`;
  const sizeClasses = `button--${size}`;
  const fullWidthClasses = fullWidth ? 'button--full-width' : '';
  const loadingClasses = loading ? 'button--loading' : '';
  const disabledClasses = (disabled || loading) ? 'button--disabled' : '';

  const allClasses = [
    baseClasses,
    variantClasses,
    sizeClasses,
    fullWidthClasses,
    loadingClasses,
    disabledClasses,
    className,
  ].filter(Boolean).join(' ');

  return (
    <button
      {...props}
      className={allClasses}
      disabled={disabled || loading}
      aria-busy={loading}
    >
      {loading && (
        <span className="button__spinner" aria-hidden="true">
          ⟳
        </span>
      )}

      {leftIcon && !loading && (
        <span className="button__icon button__icon--left" aria-hidden="true">
          {leftIcon}
        </span>
      )}

      <span className="button__content">
        {children}
      </span>

      {rightIcon && !loading && (
        <span className="button__icon button__icon--right" aria-hidden="true">
          {rightIcon}
        </span>
      )}
    </button>
  );
};

export default Button;