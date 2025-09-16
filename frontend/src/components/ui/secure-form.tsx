"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, FormProvider, FieldValues, DefaultValues } from "react-hook-form";
import { z } from "zod";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";

import {
  securityAwareFetch,
  useCSRF,
  RateLimitWarning,
  useRateLimit,
  sanitizeText,
  RateLimitError,
} from "@/lib/security";

/**
 * Secure form props interface
 */
export interface SecureFormProps<TFieldValues extends FieldValues> {
  schema: z.ZodSchema<TFieldValues>;
  defaultValues?: DefaultValues<TFieldValues>;
  onSubmit: (data: TFieldValues) => Promise<void> | void;
  action?: string;
  method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  className?: string;
  children: React.ReactNode;
  submitText?: string;
  loadingText?: string;
  disabled?: boolean;
  showRateLimitWarning?: boolean;
  sanitizeInputs?: boolean;
}

/**
 * Secure form component with built-in security features
 */
export function SecureForm<TFieldValues extends FieldValues>({
  schema,
  defaultValues,
  onSubmit,
  action,
  method = 'POST',
  className,
  children,
  submitText = 'Submit',
  loadingText = 'Submitting...',
  disabled = false,
  showRateLimitWarning = true,
  sanitizeInputs = true,
}: SecureFormProps<TFieldValues>) {
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const { token: csrfToken, loading: csrfLoading, error: csrfError } = useCSRF();
  const { isLimited, warningLevel } = useRateLimit(action || '/api/submit');

  const form = useForm<TFieldValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  const handleSubmit = React.useCallback(
    async (data: TFieldValues) => {
      if (isLimited) {
        setSubmitError('Rate limit exceeded. Please wait before submitting again.');
        return;
      }

      setIsSubmitting(true);
      setSubmitError(null);

      try {
        // Sanitize inputs if enabled
        let processedData = data;
        if (sanitizeInputs) {
          processedData = sanitizeFormData(data);
        }

        // Call the onSubmit handler
        if (action) {
          await submitToServer(action, processedData, method);
        } else {
          await onSubmit(processedData);
        }

        // Reset form on successful submission
        form.reset();
      } catch (error) {
        if (error instanceof RateLimitError) {
          setSubmitError(`Rate limit exceeded. ${error.state ? `Try again after ${error.state.reset.toLocaleTimeString()}` : ''}`);
        } else if (error instanceof Error) {
          setSubmitError(error.message);
        } else {
          setSubmitError('Form submission failed. Please try again.');
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [action, method, onSubmit, sanitizeInputs, isLimited, form]
  );

  const submitToServer = async (url: string, data: TFieldValues, httpMethod: string) => {
    const response = await securityAwareFetch(url, {
      method: httpMethod,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Server error: ${response.status}`);
    }

    return response.json();
  };

  // Show loading state while CSRF token is loading
  if (csrfLoading) {
    return (
      <div className={cn("space-y-4", className)}>
        <div className="text-center text-muted-foreground">
          Initializing secure form...
        </div>
      </div>
    );
  }

  // Show CSRF error if token failed to load
  if (csrfError) {
    return (
      <div className={cn("space-y-4", className)}>
        <div className="text-center text-destructive">
          Security initialization failed: {csrfError}
        </div>
      </div>
    );
  }

  const isFormDisabled = disabled || isSubmitting || isLimited || !csrfToken;

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className={cn("space-y-6", className)}>
        {/* Rate limit warning */}
        {showRateLimitWarning && (
          <RateLimitWarning
            endpoint={action || '/api/submit'}
            className={warningLevel !== 'none' ? 'mb-4' : ''}
          />
        )}

        {/* Form fields */}
        {children}

        {/* Submit error */}
        {submitError && (
          <div className="p-3 text-sm text-red-700 bg-red-100 border border-red-300 rounded-md">
            {submitError}
          </div>
        )}

        {/* Submit button */}
        <Button
          type="submit"
          disabled={isFormDisabled}
          className="w-full"
        >
          {isSubmitting ? loadingText : submitText}
        </Button>

        {/* Security info */}
        <div className="text-xs text-muted-foreground text-center">
          🔒 This form is protected by CSRF tokens and rate limiting
        </div>
      </form>
    </FormProvider>
  );
}

/**
 * Secure text input with built-in sanitization
 */
export interface SecureTextInputProps {
  name: string;
  label: string;
  placeholder?: string;
  description?: string;
  maxLength?: number;
  sanitize?: boolean;
  className?: string;
}

export function SecureTextInput({
  name,
  label,
  placeholder,
  description,
  maxLength,
  sanitize = true,
  className,
}: SecureTextInputProps) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <input
              {...field}
              type="text"
              placeholder={placeholder}
              maxLength={maxLength}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              onChange={(e) => {
                const value = sanitize ? sanitizeText(e.target.value, maxLength) : e.target.value;
                field.onChange(value);
              }}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Secure textarea with built-in sanitization
 */
export interface SecureTextareaProps {
  name: string;
  label: string;
  placeholder?: string;
  description?: string;
  maxLength?: number;
  rows?: number;
  sanitize?: boolean;
  className?: string;
}

export function SecureTextarea({
  name,
  label,
  placeholder,
  description,
  maxLength = 2000,
  rows = 4,
  sanitize = true,
  className,
}: SecureTextareaProps) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <textarea
              {...field}
              placeholder={placeholder}
              maxLength={maxLength}
              rows={rows}
              className="flex min-h-[60px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              onChange={(e) => {
                const value = sanitize ? sanitizeText(e.target.value, maxLength) : e.target.value;
                field.onChange(value);
              }}
            />
          </FormControl>
          {description && (
            <FormDescription>
              {description} {maxLength && `(${field.value?.length || 0}/${maxLength})`}
            </FormDescription>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Secure email input
 */
export interface SecureEmailInputProps {
  name: string;
  label?: string;
  placeholder?: string;
  description?: string;
  className?: string;
}

export function SecureEmailInput({
  name,
  label = 'Email',
  placeholder = 'Enter your email',
  description,
  className,
}: SecureEmailInputProps) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <input
              {...field}
              type="email"
              placeholder={placeholder}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              onChange={(e) => {
                // Basic email sanitization
                const value = e.target.value.toLowerCase().trim();
                field.onChange(value);
              }}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Secure password input
 */
export interface SecurePasswordInputProps {
  name: string;
  label?: string;
  placeholder?: string;
  description?: string;
  showStrength?: boolean;
  className?: string;
}

export function SecurePasswordInput({
  name,
  label = 'Password',
  placeholder = 'Enter your password',
  description,
  showStrength = true,
  className,
}: SecurePasswordInputProps) {
  const [showPassword, setShowPassword] = React.useState(false);

  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <div className="relative">
              <input
                {...field}
                type={showPassword ? 'text' : 'password'}
                placeholder={placeholder}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 pr-10 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </Button>
            </div>
          </FormControl>
          {showStrength && field.value && (
            <div className="mt-2">
              <PasswordStrength password={field.value} />
            </div>
          )}
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * Password strength indicator
 */
interface PasswordStrengthProps {
  password: string;
}

function PasswordStrength({ password }: PasswordStrengthProps) {
  const getStrength = (pwd: string): { score: number; label: string; color: string } => {
    if (!pwd) return { score: 0, label: 'None', color: 'bg-gray-300' };

    let score = 0;
    if (pwd.length >= 8) score += 1;
    if (/[a-z]/.test(pwd)) score += 1;
    if (/[A-Z]/.test(pwd)) score += 1;
    if (/\d/.test(pwd)) score += 1;
    if (/[@$!%*?&]/.test(pwd)) score += 1;

    const labels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong'];
    const colors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-blue-500', 'bg-green-500'];

    return {
      score,
      label: labels[Math.min(score, 4)],
      color: colors[Math.min(score, 4)],
    };
  };

  const strength = getStrength(password);

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span>Password strength:</span>
        <span className={`font-medium ${
          strength.score <= 1 ? 'text-red-600' :
          strength.score <= 2 ? 'text-orange-600' :
          strength.score <= 3 ? 'text-yellow-600' :
          'text-green-600'
        }`}>
          {strength.label}
        </span>
      </div>
      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${strength.color}`}
          style={{ width: `${(strength.score / 5) * 100}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Utility function to sanitize form data
 */
function sanitizeFormData<T extends FieldValues>(data: T): T {
  const sanitized = { ...data };

  Object.keys(sanitized).forEach((key) => {
    const value = sanitized[key];
    if (typeof value === 'string') {
      sanitized[key] = sanitizeText(value);
    }
  });

  return sanitized;
}

export {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormDescription,
};