import type { APIError } from '@/types/boxParams';

/**
 * Error handling utilities for Claude API integration
 */

export enum ErrorCode {
  // Network errors
  NETWORK_ERROR = 'network_error',
  TIMEOUT_ERROR = 'timeout_error',
  CONNECTION_ERROR = 'connection_error',

  // Authentication errors
  INVALID_API_KEY = 'invalid_api_key',
  UNAUTHORIZED = 'unauthorized',
  FORBIDDEN = 'forbidden',

  // Rate limiting errors
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  QUOTA_EXCEEDED = 'quota_exceeded',
  DAILY_LIMIT_EXCEEDED = 'daily_limit_exceeded',

  // Claude API specific errors
  CLAUDE_OVERLOADED = 'claude_overloaded',
  CLAUDE_ERROR = 'claude_error',
  INVALID_REQUEST = 'invalid_request',
  CONTENT_FILTERED = 'content_filtered',

  // Image processing errors
  IMAGE_TOO_LARGE = 'image_too_large',
  INVALID_IMAGE_FORMAT = 'invalid_image_format',
  IMAGE_PROCESSING_FAILED = 'image_processing_failed',

  // Response processing errors
  RESPONSE_PARSING_ERROR = 'response_parsing_error',
  INVALID_RESPONSE_FORMAT = 'invalid_response_format',
  MISSING_REQUIRED_DATA = 'missing_required_data',

  // Generic errors
  UNKNOWN_ERROR = 'unknown_error',
  INTERNAL_ERROR = 'internal_error',
}

export interface ErrorDetails {
  code: ErrorCode;
  message: string;
  userMessage: string;
  suggestion?: string;
  retryable: boolean;
  retryAfter?: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Map HTTP status codes and Claude API errors to our error system
 */
export function mapError(error: any): APIError {
  // Handle network errors
  if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
    return createAPIError(ErrorCode.NETWORK_ERROR, error);
  }

  if (error.name === 'AbortError' || error.code === 'TIMEOUT') {
    return createAPIError(ErrorCode.TIMEOUT_ERROR, error);
  }

  // Handle HTTP status codes
  if (error.status) {
    switch (error.status) {
      case 401:
        return createAPIError(ErrorCode.UNAUTHORIZED, error);
      case 403:
        return createAPIError(ErrorCode.FORBIDDEN, error);
      case 429:
        return createAPIError(ErrorCode.RATE_LIMIT_EXCEEDED, error);
      case 500:
      case 502:
      case 503:
      case 504:
        return createAPIError(ErrorCode.CLAUDE_OVERLOADED, error);
      default:
        return createAPIError(ErrorCode.CLAUDE_ERROR, error);
    }
  }

  // Handle Claude API specific errors
  if (error.error?.type) {
    switch (error.error.type) {
      case 'invalid_request_error':
        return createAPIError(ErrorCode.INVALID_REQUEST, error);
      case 'authentication_error':
        return createAPIError(ErrorCode.INVALID_API_KEY, error);
      case 'permission_error':
        return createAPIError(ErrorCode.FORBIDDEN, error);
      case 'rate_limit_error':
        return createAPIError(ErrorCode.RATE_LIMIT_EXCEEDED, error);
      case 'api_error':
        return createAPIError(ErrorCode.CLAUDE_ERROR, error);
      case 'overloaded_error':
        return createAPIError(ErrorCode.CLAUDE_OVERLOADED, error);
      default:
        return createAPIError(ErrorCode.UNKNOWN_ERROR, error);
    }
  }

  // Handle response parsing errors
  if (error.message?.includes('JSON')) {
    return createAPIError(ErrorCode.RESPONSE_PARSING_ERROR, error);
  }

  // Default to unknown error
  return createAPIError(ErrorCode.UNKNOWN_ERROR, error);
}

function createAPIError(code: ErrorCode, originalError: any): APIError {
  const details = getErrorDetails(code);

  return {
    code,
    message: details.message,
    details: {
      originalError: originalError.message || originalError,
      userMessage: details.userMessage,
      suggestion: details.suggestion,
      severity: details.severity,
      retryable: details.retryable,
      timestamp: new Date().toISOString(),
    },
    retryAfter: details.retryAfter || originalError.retryAfter,
  };
}

function getErrorDetails(code: ErrorCode): ErrorDetails {
  switch (code) {
    case ErrorCode.NETWORK_ERROR:
      return {
        code,
        message: 'Network connection failed',
        userMessage: 'Unable to connect to the AI service. Please check your internet connection.',
        suggestion: 'Check your network connection and try again.',
        retryable: true,
        severity: 'medium',
      };

    case ErrorCode.TIMEOUT_ERROR:
      return {
        code,
        message: 'Request timed out',
        userMessage: 'The AI analysis is taking longer than expected.',
        suggestion: 'Try again with a smaller image or simpler request.',
        retryable: true,
        severity: 'medium',
      };

    case ErrorCode.INVALID_API_KEY:
      return {
        code,
        message: 'Invalid or missing API key',
        userMessage: 'AI service authentication failed.',
        suggestion: 'Please check your API key configuration.',
        retryable: false,
        severity: 'critical',
      };

    case ErrorCode.UNAUTHORIZED:
      return {
        code,
        message: 'Unauthorized access',
        userMessage: 'Access to the AI service was denied.',
        suggestion: 'Please check your API credentials.',
        retryable: false,
        severity: 'high',
      };

    case ErrorCode.RATE_LIMIT_EXCEEDED:
      return {
        code,
        message: 'Rate limit exceeded',
        userMessage: 'You\'ve made too many requests. Please wait before trying again.',
        suggestion: 'Wait a few minutes before making another request.',
        retryable: true,
        retryAfter: 60,
        severity: 'medium',
      };

    case ErrorCode.QUOTA_EXCEEDED:
      return {
        code,
        message: 'Usage quota exceeded',
        userMessage: 'Your monthly usage limit has been reached.',
        suggestion: 'Consider upgrading your plan or wait until next month.',
        retryable: false,
        severity: 'high',
      };

    case ErrorCode.CLAUDE_OVERLOADED:
      return {
        code,
        message: 'Claude API is temporarily overloaded',
        userMessage: 'The AI service is currently busy. Please try again in a few moments.',
        suggestion: 'Wait a few minutes and try again.',
        retryable: true,
        retryAfter: 30,
        severity: 'medium',
      };

    case ErrorCode.IMAGE_TOO_LARGE:
      return {
        code,
        message: 'Image file is too large',
        userMessage: 'The uploaded image is too large to process.',
        suggestion: 'Please resize your image to under 20MB and try again.',
        retryable: true,
        severity: 'low',
      };

    case ErrorCode.INVALID_IMAGE_FORMAT:
      return {
        code,
        message: 'Unsupported image format',
        userMessage: 'The image format is not supported.',
        suggestion: 'Please use JPEG, PNG, or WebP format.',
        retryable: true,
        severity: 'low',
      };

    case ErrorCode.CONTENT_FILTERED:
      return {
        code,
        message: 'Content was filtered by Claude',
        userMessage: 'The image content couldn\'t be processed due to safety filters.',
        suggestion: 'Try with a different image that clearly shows a box or container design.',
        retryable: true,
        severity: 'low',
      };

    case ErrorCode.RESPONSE_PARSING_ERROR:
      return {
        code,
        message: 'Failed to parse AI response',
        userMessage: 'The AI response couldn\'t be processed.',
        suggestion: 'Try again, or contact support if the problem persists.',
        retryable: true,
        severity: 'medium',
      };

    case ErrorCode.INVALID_RESPONSE_FORMAT:
      return {
        code,
        message: 'AI response format is invalid',
        userMessage: 'The AI returned an unexpected response format.',
        suggestion: 'Try your request again with a clearer image or prompt.',
        retryable: true,
        severity: 'medium',
      };

    default:
      return {
        code: ErrorCode.UNKNOWN_ERROR,
        message: 'An unknown error occurred',
        userMessage: 'Something went wrong. Please try again.',
        suggestion: 'Try again, or contact support if the problem persists.',
        retryable: true,
        severity: 'medium',
      };
  }
}

/**
 * Retry logic for API calls
 */
export interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  backoffFactor: number;
  retryableErrors: ErrorCode[];
}

export const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 30000, // 30 seconds
  backoffFactor: 2,
  retryableErrors: [
    ErrorCode.NETWORK_ERROR,
    ErrorCode.TIMEOUT_ERROR,
    ErrorCode.CLAUDE_OVERLOADED,
    ErrorCode.RATE_LIMIT_EXCEEDED,
  ],
};

export async function retryOperation<T>(
  operation: () => Promise<T>,
  config: RetryConfig = DEFAULT_RETRY_CONFIG
): Promise<T> {
  let lastError: APIError;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = mapError(error);

      // Don't retry if this is the last attempt
      if (attempt === config.maxRetries) {
        throw lastError;
      }

      // Don't retry if error is not retryable
      if (!config.retryableErrors.includes(lastError.code as ErrorCode)) {
        throw lastError;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        config.baseDelay * Math.pow(config.backoffFactor, attempt),
        config.maxDelay
      );

      // Use custom retry delay if specified in error
      const actualDelay = lastError.retryAfter ? lastError.retryAfter * 1000 : delay;

      await new Promise(resolve => setTimeout(resolve, actualDelay));
    }
  }

  throw lastError!;
}

/**
 * Format error for user display
 */
export function formatErrorForUser(error: APIError): string {
  const details = error.details as any;
  let message = details?.userMessage || error.message;

  if (details?.suggestion) {
    message += `\n\nSuggestion: ${details.suggestion}`;
  }

  return message;
}

/**
 * Check if error should be logged for monitoring
 */
export function shouldLogError(error: APIError): boolean {
  const details = error.details as any;
  return details?.severity === 'high' || details?.severity === 'critical';
}

/**
 * Create user-friendly error notifications
 */
export function createErrorNotification(error: APIError) {
  const details = error.details as any;

  return {
    type: details?.severity === 'critical' ? 'error' : 'warning',
    title: getErrorTitle(error.code as ErrorCode),
    message: formatErrorForUser(error),
    autoHide: details?.severity === 'low' || details?.severity === 'medium',
  };
}

function getErrorTitle(code: ErrorCode): string {
  switch (code) {
    case ErrorCode.NETWORK_ERROR:
    case ErrorCode.TIMEOUT_ERROR:
    case ErrorCode.CONNECTION_ERROR:
      return 'Connection Problem';

    case ErrorCode.INVALID_API_KEY:
    case ErrorCode.UNAUTHORIZED:
    case ErrorCode.FORBIDDEN:
      return 'Authentication Error';

    case ErrorCode.RATE_LIMIT_EXCEEDED:
    case ErrorCode.QUOTA_EXCEEDED:
      return 'Usage Limit Reached';

    case ErrorCode.CLAUDE_OVERLOADED:
      return 'Service Temporarily Unavailable';

    case ErrorCode.IMAGE_TOO_LARGE:
    case ErrorCode.INVALID_IMAGE_FORMAT:
      return 'Image Issue';

    case ErrorCode.CONTENT_FILTERED:
      return 'Content Not Supported';

    default:
      return 'Analysis Error';
  }
}