/**
 * Integration tests for secure form components
 */

import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { z } from 'zod';

import {
  SecureForm,
  SecureTextInput,
  SecureTextarea,
  SecureEmailInput,
  SecurePasswordInput,
} from '../secure-form';

// Mock the security hooks and utilities
jest.mock('../../../lib/security', () => ({
  securityAwareFetch: jest.fn(),
  useCSRF: () => ({
    token: { token: 'mock-csrf-token', headerName: 'X-CSRF-Token', expiry: new Date(Date.now() + 3600000) },
    loading: false,
    error: null,
  }),
  useRateLimit: () => ({
    isLimited: false,
    warningLevel: 'none',
    state: null,
  }),
  sanitizeText: (text: string) => text.replace(/<[^>]*>/g, ''),
  RateLimitWarning: ({ children }: any) => children || null,
  RateLimitError: class extends Error {},
}));

// Mock Next.js router
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));

describe('Secure Form Components', () => {
  const user = userEvent.setup();

  describe('SecureForm', () => {
    const mockSchema = z.object({
      name: z.string().min(1, 'Name is required'),
      email: z.string().email('Invalid email'),
    });

    const mockOnSubmit = jest.fn();

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should render form with CSRF protection message', () => {
      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={mockOnSubmit}
          submitText="Submit Form"
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      expect(screen.getByText(/This form is protected by CSRF tokens/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Submit Form' })).toBeInTheDocument();
    });

    it('should validate form fields before submission', async () => {
      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={mockOnSubmit}
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      // Should show validation errors
      await waitFor(() => {
        expect(screen.getByText('Name is required')).toBeInTheDocument();
        expect(screen.getByText('Invalid email')).toBeInTheDocument();
      });

      expect(mockOnSubmit).not.toHaveBeenCalled();
    });

    it('should submit form with valid data', async () => {
      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={mockOnSubmit}
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      // Fill in valid data
      const nameInput = screen.getByLabelText('Name');
      const emailInput = screen.getByLabelText('Email');

      await user.type(nameInput, 'John Doe');
      await user.type(emailInput, 'john@example.com');

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith({
          name: 'John Doe',
          email: 'john@example.com',
        });
      });
    });

    it('should sanitize inputs when enabled', async () => {
      const mockSanitizeOnSubmit = jest.fn();

      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={mockSanitizeOnSubmit}
          sanitizeInputs={true}
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      // Fill in data with HTML
      const nameInput = screen.getByLabelText('Name');
      const emailInput = screen.getByLabelText('Email');

      await user.type(nameInput, '<script>alert("xss")</script>John');
      await user.type(emailInput, 'john@example.com');

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockSanitizeOnSubmit).toHaveBeenCalledWith({
          name: 'John', // HTML should be stripped
          email: 'john@example.com',
        });
      });
    });

    it('should show loading state during submission', async () => {
      const slowOnSubmit = jest.fn().mockImplementation(
        () => new Promise(resolve => setTimeout(resolve, 100))
      );

      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={slowOnSubmit}
          loadingText="Submitting..."
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      // Fill in valid data
      await user.type(screen.getByLabelText('Name'), 'John Doe');
      await user.type(screen.getByLabelText('Email'), 'john@example.com');

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      // Should show loading state
      expect(screen.getByText('Submitting...')).toBeInTheDocument();
      expect(submitButton).toBeDisabled();

      // Wait for submission to complete
      await waitFor(() => {
        expect(screen.queryByText('Submitting...')).not.toBeInTheDocument();
      });
    });

    it('should handle submission errors', async () => {
      const errorOnSubmit = jest.fn().mockRejectedValue(new Error('Server error'));

      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={errorOnSubmit}
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      // Fill in valid data
      await user.type(screen.getByLabelText('Name'), 'John Doe');
      await user.type(screen.getByLabelText('Email'), 'john@example.com');

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Server error')).toBeInTheDocument();
      });
    });

    it('should disable form when rate limited', () => {
      const mockUseRateLimit = require('../../../lib/security').useRateLimit;
      mockUseRateLimit.mockReturnValue({
        isLimited: true,
        warningLevel: 'critical',
      });

      render(
        <SecureForm
          schema={mockSchema}
          onSubmit={mockOnSubmit}
        >
          <SecureTextInput name="name" label="Name" />
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      expect(submitButton).toBeDisabled();
    });
  });

  describe('SecureTextInput', () => {
    it('should render with label and validation', async () => {
      const schema = z.object({
        message: z.string().min(3, 'Too short'),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextInput
            name="message"
            label="Message"
            placeholder="Enter message"
            description="Enter your message here"
            maxLength={100}
          />
        </SecureForm>
      );

      const input = screen.getByLabelText('Message');
      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute('placeholder', 'Enter message');
      expect(input).toHaveAttribute('maxLength', '100');
      expect(screen.getByText('Enter your message here')).toBeInTheDocument();

      // Test validation
      await user.type(input, 'Hi');
      fireEvent.blur(input);

      await waitFor(() => {
        expect(screen.getByText('Too short')).toBeInTheDocument();
      });
    });

    it('should sanitize input on change', async () => {
      const schema = z.object({
        text: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextInput name="text" label="Text" sanitize={true} />
        </SecureForm>
      );

      const input = screen.getByLabelText('Text');
      await user.type(input, '<script>alert("xss")</script>Hello');

      // HTML should be stripped
      expect(input).toHaveValue('Hello');
    });
  });

  describe('SecureTextarea', () => {
    it('should render with character count', async () => {
      const schema = z.object({
        description: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextarea
            name="description"
            label="Description"
            maxLength={200}
            rows={4}
          />
        </SecureForm>
      );

      const textarea = screen.getByLabelText('Description');
      expect(textarea).toBeInTheDocument();
      expect(textarea).toHaveAttribute('rows', '4');
      expect(textarea).toHaveAttribute('maxLength', '200');

      await user.type(textarea, 'Hello World');
      expect(screen.getByText('(11/200)')).toBeInTheDocument();
    });

    it('should sanitize textarea content', async () => {
      const schema = z.object({
        content: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextarea name="content" label="Content" sanitize={true} />
        </SecureForm>
      );

      const textarea = screen.getByLabelText('Content');
      await user.type(textarea, '<img src="x" onerror="alert(1)">Text content');

      expect(textarea).toHaveValue('Text content');
    });
  });

  describe('SecureEmailInput', () => {
    it('should normalize email input', async () => {
      const schema = z.object({
        email: z.string().email(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Email');
      await user.type(input, '  JOHN@EXAMPLE.COM  ');

      expect(input).toHaveValue('john@example.com');
    });

    it('should validate email format', async () => {
      const schema = z.object({
        email: z.string().email('Invalid email format'),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureEmailInput name="email" label="Email" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Email');
      await user.type(input, 'invalid-email');
      fireEvent.blur(input);

      await waitFor(() => {
        expect(screen.getByText('Invalid email format')).toBeInTheDocument();
      });
    });
  });

  describe('SecurePasswordInput', () => {
    it('should toggle password visibility', async () => {
      const schema = z.object({
        password: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecurePasswordInput name="password" label="Password" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Password');
      const toggleButton = screen.getByRole('button');

      expect(input).toHaveAttribute('type', 'password');

      await user.click(toggleButton);
      expect(input).toHaveAttribute('type', 'text');

      await user.click(toggleButton);
      expect(input).toHaveAttribute('type', 'password');
    });

    it('should show password strength indicator', async () => {
      const schema = z.object({
        password: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecurePasswordInput name="password" label="Password" showStrength={true} />
        </SecureForm>
      );

      const input = screen.getByLabelText('Password');

      // Test weak password
      await user.type(input, 'weak');
      expect(screen.getByText('Very Weak')).toBeInTheDocument();

      // Test strong password
      await user.clear(input);
      await user.type(input, 'StrongPass123!');
      expect(screen.getByText('Strong')).toBeInTheDocument();
    });

    it('should validate password strength requirements', async () => {
      const schema = z.object({
        password: z.string().min(8).regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecurePasswordInput name="password" label="Password" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Password');
      await user.type(input, 'weakpass');
      fireEvent.blur(input);

      await waitFor(() => {
        expect(screen.getByText(/Invalid/)).toBeInTheDocument();
      });
    });
  });

  describe('Form Integration', () => {
    it('should handle complex form with all field types', async () => {
      const schema = z.object({
        name: z.string().min(2),
        email: z.string().email(),
        password: z.string().min(8),
        bio: z.string().max(500),
      });

      const mockOnSubmit = jest.fn();

      render(
        <SecureForm schema={schema} onSubmit={mockOnSubmit}>
          <SecureTextInput name="name" label="Full Name" />
          <SecureEmailInput name="email" />
          <SecurePasswordInput name="password" />
          <SecureTextarea name="bio" label="Biography" maxLength={500} />
        </SecureForm>
      );

      // Fill out form
      await user.type(screen.getByLabelText('Full Name'), 'John Doe');
      await user.type(screen.getByLabelText('Email'), 'john@example.com');
      await user.type(screen.getByLabelText('Password'), 'SecurePass123!');
      await user.type(screen.getByLabelText('Biography'), 'This is my bio');

      // Submit form
      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(mockOnSubmit).toHaveBeenCalledWith({
          name: 'John Doe',
          email: 'john@example.com',
          password: 'SecurePass123!',
          bio: 'This is my bio',
        });
      });
    });

    it('should reset form after successful submission', async () => {
      const schema = z.object({
        name: z.string(),
      });

      const mockOnSubmit = jest.fn().mockResolvedValue(undefined);

      render(
        <SecureForm schema={schema} onSubmit={mockOnSubmit}>
          <SecureTextInput name="name" label="Name" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Name');
      await user.type(input, 'John Doe');

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(input).toHaveValue('');
      });
    });

    it('should maintain form state on submission error', async () => {
      const schema = z.object({
        name: z.string(),
      });

      const mockOnSubmit = jest.fn().mockRejectedValue(new Error('Server error'));

      render(
        <SecureForm schema={schema} onSubmit={mockOnSubmit}>
          <SecureTextInput name="name" label="Name" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Name');
      await user.type(input, 'John Doe');

      const submitButton = screen.getByRole('button', { name: 'Submit' });
      await user.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText('Server error')).toBeInTheDocument();
      });

      // Form should maintain its state
      expect(input).toHaveValue('John Doe');
    });
  });

  describe('Accessibility', () => {
    it('should have proper ARIA attributes', () => {
      const schema = z.object({
        name: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextInput
            name="name"
            label="Name"
            description="Enter your full name"
          />
        </SecureForm>
      );

      const input = screen.getByLabelText('Name');
      expect(input).toHaveAttribute('aria-describedby');
      expect(input).toHaveAttribute('aria-invalid', 'false');
    });

    it('should update ARIA attributes on validation errors', async () => {
      const schema = z.object({
        name: z.string().min(2, 'Name too short'),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextInput name="name" label="Name" />
        </SecureForm>
      );

      const input = screen.getByLabelText('Name');
      await user.type(input, 'A');
      fireEvent.blur(input);

      await waitFor(() => {
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(screen.getByText('Name too short')).toBeInTheDocument();
      });
    });

    it('should support keyboard navigation', async () => {
      const schema = z.object({
        field1: z.string(),
        field2: z.string(),
      });

      render(
        <SecureForm schema={schema} onSubmit={jest.fn()}>
          <SecureTextInput name="field1" label="Field 1" />
          <SecureTextInput name="field2" label="Field 2" />
        </SecureForm>
      );

      const field1 = screen.getByLabelText('Field 1');
      const field2 = screen.getByLabelText('Field 2');

      field1.focus();
      expect(field1).toHaveFocus();

      await user.tab();
      expect(field2).toHaveFocus();
    });
  });
});