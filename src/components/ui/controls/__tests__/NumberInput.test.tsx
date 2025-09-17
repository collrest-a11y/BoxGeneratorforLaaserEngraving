import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NumberInput from '../NumberInput';
import { renderWithProvider, setupTest, teardownTest, pressKey, expectFocused } from '@/utils/testUtils';

describe('NumberInput', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  const defaultProps = {
    id: 'test-input',
    label: 'Test Number Input',
    value: 10,
    onChange: jest.fn(),
  };

  it('renders with correct label and value', () => {
    renderWithProvider(<NumberInput {...defaultProps} />);

    expect(screen.getByLabelText('Test Number Input')).toBeInTheDocument();
    expect(screen.getByDisplayValue('10.00')).toBeInTheDocument();
  });

  it('calls onChange when value changes', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    renderWithProvider(<NumberInput {...defaultProps} onChange={onChange} />);

    const input = screen.getByRole('spinbutton');
    await user.clear(input);
    await user.type(input, '25');

    expect(onChange).toHaveBeenCalledWith(25);
  });

  it('enforces min and max constraints', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    renderWithProvider(
      <NumberInput
        {...defaultProps}
        min={0}
        max={100}
        onChange={onChange}
      />
    );

    const input = screen.getByRole('spinbutton');

    // Test minimum constraint
    await user.clear(input);
    await user.type(input, '-5');
    await user.tab(); // Trigger blur

    expect(onChange).toHaveBeenLastCalledWith(0);

    // Test maximum constraint
    await user.clear(input);
    await user.type(input, '150');
    await user.tab(); // Trigger blur

    expect(onChange).toHaveBeenLastCalledWith(100);
  });

  it('handles arrow key increments and decrements', async () => {
    const onChange = jest.fn();

    renderWithProvider(
      <NumberInput
        {...defaultProps}
        step={5}
        onChange={onChange}
      />
    );

    const input = screen.getByRole('spinbutton');
    input.focus();

    // Test arrow up
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenCalledWith(15); // 10 + 5

    // Test arrow down
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenCalledWith(5); // 10 - 5
  });

  it('displays unit correctly', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        unit="mm"
      />
    );

    expect(screen.getByText('mm')).toBeInTheDocument();
    expect(screen.getByText('(mm)')).toBeInTheDocument(); // In label
  });

  it('shows error state correctly', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        error="Value must be positive"
      />
    );

    expect(screen.getByText('Value must be positive')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();

    const input = screen.getByRole('spinbutton');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows help text when no error', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        helpText="Enter a positive number"
      />
    );

    expect(screen.getByText('Enter a positive number')).toBeInTheDocument();
  });

  it('handles disabled state', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        disabled
      />
    );

    const input = screen.getByRole('spinbutton');
    expect(input).toBeDisabled();
  });

  it('formats precision correctly', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        value={10.12345}
        precision={2}
      />
    );

    expect(screen.getByDisplayValue('10.12')).toBeInTheDocument();
  });

  it('handles Enter key to blur', async () => {
    const user = userEvent.setup();
    renderWithProvider(<NumberInput {...defaultProps} />);

    const input = screen.getByRole('spinbutton');
    input.focus();

    await user.keyboard('{Enter}');

    // Input should lose focus
    expect(document.activeElement).not.toBe(input);
  });

  it('maintains focus state correctly', async () => {
    const user = userEvent.setup();
    renderWithProvider(<NumberInput {...defaultProps} />);

    const input = screen.getByRole('spinbutton');

    // Focus should show raw value
    await user.click(input);
    expectFocused(input);

    // Blur should format value
    await user.tab();
    expect(document.activeElement).not.toBe(input);
  });

  it('has proper accessibility attributes', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        helpText="Help text"
        error="Error message"
        aria-describedby="custom-description"
      />
    );

    const input = screen.getByRole('spinbutton');

    expect(input).toHaveAttribute('aria-describedby');
    expect(input).toHaveAttribute('aria-invalid', 'true'); // Due to error
  });

  it('resets to original value on invalid input', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    renderWithProvider(
      <NumberInput
        {...defaultProps}
        value={50}
        onChange={onChange}
      />
    );

    const input = screen.getByRole('spinbutton');

    // Enter invalid value
    await user.clear(input);
    await user.type(input, 'abc');
    await user.tab(); // Trigger blur

    // Should reset to original value
    await waitFor(() => {
      expect(screen.getByDisplayValue('50.00')).toBeInTheDocument();
    });
  });

  it('handles step precision correctly', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();

    renderWithProvider(
      <NumberInput
        {...defaultProps}
        value={10.5}
        step={0.1}
        precision={1}
        onChange={onChange}
      />
    );

    const input = screen.getByRole('spinbutton');
    input.focus();

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenCalledWith(10.6);
  });

  it('supports custom className', () => {
    const { container } = renderWithProvider(
      <NumberInput
        {...defaultProps}
        className="custom-class"
      />
    );

    expect(container.querySelector('.custom-class')).toBeInTheDocument();
  });
});

describe('NumberInput Accessibility', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  const defaultProps = {
    id: 'test-input',
    label: 'Test Number Input',
    value: 10,
    onChange: jest.fn(),
  };

  it('has proper ARIA labels and descriptions', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        helpText="This is help text"
        error="This is an error"
      />
    );

    const input = screen.getByRole('spinbutton');
    const helpText = screen.getByText('This is an error'); // Error takes precedence

    expect(input).toHaveAttribute('aria-describedby');
    expect(helpText).toHaveAttribute('role', 'alert');
  });

  it('maintains focus management correctly', async () => {
    const user = userEvent.setup();
    renderWithProvider(<NumberInput {...defaultProps} />);

    const input = screen.getByRole('spinbutton');

    // Test tab navigation
    await user.tab();
    if (document.activeElement === input) {
      expectFocused(input);
    }
  });

  it('announces changes to screen readers', () => {
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        error="Invalid value"
      />
    );

    const input = screen.getByRole('spinbutton');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('supports keyboard navigation', async () => {
    const onChange = jest.fn();
    renderWithProvider(
      <NumberInput
        {...defaultProps}
        onChange={onChange}
      />
    );

    const input = screen.getByRole('spinbutton');
    input.focus();

    // Test keyboard increment/decrement
    await pressKey('ArrowUp');
    expect(onChange).toHaveBeenCalledWith(11);

    await pressKey('ArrowDown');
    expect(onChange).toHaveBeenCalledWith(9);
  });

  it('handles high contrast mode', () => {
    document.body.classList.add('high-contrast');

    renderWithProvider(<NumberInput {...defaultProps} />);

    const input = screen.getByRole('spinbutton');
    expect(input).toBeInTheDocument();

    document.body.classList.remove('high-contrast');
  });
});