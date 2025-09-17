import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { mockClaudeService } from '@/services/mockClaudeService';
import type {
  ImageAnalysisRequest,
  ImageAnalysisResponse,
  AIRefinementRequest,
  AIRefinementResponse,
  UsageStats,
  RateLimitInfo,
  APIError,
} from '@/types/boxParams';

// API configuration
const CLAUDE_API_BASE_URL = import.meta.env.VITE_CLAUDE_API_URL || '/api/claude';
const API_VERSION = 'v1';

interface ClaudeAPIResponse<T> {
  data: T;
  usage?: {
    tokens: number;
    cost: number;
  };
  rateLimit?: RateLimitInfo;
}

export const claudeApiService = createApi({
  reducerPath: 'claudeApi',
  baseQuery: fetchBaseQuery({
    baseUrl: `${CLAUDE_API_BASE_URL}/${API_VERSION}`,
    prepareHeaders: (headers, { getState }) => {
      // Add API key from environment or state
      const apiKey = import.meta.env.VITE_CLAUDE_API_KEY;
      if (apiKey) {
        headers.set('authorization', `Bearer ${apiKey}`);
      }

      headers.set('content-type', 'application/json');
      headers.set('anthropic-version', '2023-06-01');

      return headers;
    },
    // Transform response to handle Claude API format
    responseHandler: async (response) => {
      const data = await response.json();

      // Handle Claude API error format
      if (!response.ok) {
        const error: APIError = {
          code: data.error?.type || 'unknown_error',
          message: data.error?.message || 'An unknown error occurred',
          details: data.error,
          retryAfter: response.headers.get('retry-after')
            ? parseInt(response.headers.get('retry-after')!)
            : undefined,
        };
        throw error;
      }

      return data;
    },
  }),
  tagTypes: ['Analysis', 'Usage'],
  endpoints: (builder) => ({
    // Analyze image for box design extraction
    analyzeImage: builder.mutation<
      ClaudeAPIResponse<ImageAnalysisResponse>,
      ImageAnalysisRequest
    >({
      queryFn: async (request) => {
        try {
          // Use mock service if enabled or API key not available
          if (mockClaudeService.shouldUseMock()) {
            const mockResponse = await mockClaudeService.analyzeImage(request);
            return {
              data: {
                data: mockResponse,
                usage: {
                  tokens: 500,
                  cost: 0.015,
                },
              }
            };
          }

          // Use real API
          const apiKey = import.meta.env.VITE_CLAUDE_API_KEY;
          if (!apiKey) {
            throw new Error('Claude API key not configured. Using mock responses.');
          }

          const response = await fetch(`${CLAUDE_API_BASE_URL}/${API_VERSION}/analyze-image`, {
            method: 'POST',
            headers: {
              'authorization': `Bearer ${apiKey}`,
              'content-type': 'application/json',
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              messages: [
                {
                  role: 'user',
                  content: [
                    {
                      type: 'text',
                      text: `Analyze this image for box design parameters. ${request.userPrompt || ''}

                      Please extract:
                      1. Dimensions (with units if visible)
                      2. Material type (if identifiable)
                      3. Joint types and specifications
                      4. Lid configuration
                      5. Any engraving or decorative elements

                      Return structured BoxParams data with confidence levels and reasoning.
                      Analysis type: ${request.analysisType}`,
                    },
                    {
                      type: 'image',
                      source: {
                        type: 'base64',
                        media_type: 'image/jpeg',
                        data: request.imageData,
                      },
                    },
                  ],
                },
              ],
              max_tokens: 2000,
              model: 'claude-3-5-sonnet-20241022',
            }),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || 'API request failed');
          }

          const responseData = await response.json();
          const content = responseData.content[0]?.text;
          const analysisData = JSON.parse(content);

          return {
            data: {
              data: {
                ...analysisData,
                processingTime: Date.now(),
              },
              usage: {
                tokens: responseData.usage?.input_tokens + responseData.usage?.output_tokens || 0,
                cost: calculateCost(responseData.usage),
              },
            }
          };
        } catch (error) {
          // Fallback to mock on any error
          console.warn('Claude API failed, falling back to mock:', error);
          const mockResponse = await mockClaudeService.analyzeImage(request);
          return {
            data: {
              data: mockResponse,
              usage: {
                tokens: 500,
                cost: 0.015,
              },
            }
          };
        }
      },
      invalidatesTags: ['Usage'],
    }),

    // Refine box parameters based on user feedback
    refineDesign: builder.mutation<
      ClaudeAPIResponse<AIRefinementResponse>,
      AIRefinementRequest
    >({
      queryFn: async (request) => {
        try {
          // Use mock service if enabled or API key not available
          if (mockClaudeService.shouldUseMock()) {
            const mockResponse = await mockClaudeService.refineDesign(request);
            return {
              data: {
                data: mockResponse,
                usage: {
                  tokens: 300,
                  cost: 0.009,
                },
              }
            };
          }

          // Use real API
          const apiKey = import.meta.env.VITE_CLAUDE_API_KEY;
          if (!apiKey) {
            throw new Error('Claude API key not configured. Using mock responses.');
          }

          const response = await fetch(`${CLAUDE_API_BASE_URL}/${API_VERSION}/refine-design`, {
            method: 'POST',
            headers: {
              'authorization': `Bearer ${apiKey}`,
              'content-type': 'application/json',
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              messages: [
                {
                  role: 'user',
                  content: `Refine these box parameters based on user feedback:

                  Current Parameters: ${JSON.stringify(request.currentParams, null, 2)}

                  User Feedback: "${request.userFeedback}"
                  Refinement Type: ${request.refinementType}

                  Please provide:
                  1. Updated parameters that address the feedback
                  2. Clear explanation of changes made
                  3. Confidence level in the refinements
                  4. List of specific changes applied

                  Return structured refinement data.`,
                },
              ],
              max_tokens: 1500,
              model: 'claude-3-5-sonnet-20241022',
            }),
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error?.message || 'API request failed');
          }

          const responseData = await response.json();
          const content = responseData.content[0]?.text;
          const refinementData = JSON.parse(content);

          return {
            data: {
              data: refinementData,
              usage: {
                tokens: responseData.usage?.input_tokens + responseData.usage?.output_tokens || 0,
                cost: calculateCost(responseData.usage),
              },
            }
          };
        } catch (error) {
          // Fallback to mock on any error
          console.warn('Claude API failed, falling back to mock:', error);
          const mockResponse = await mockClaudeService.refineDesign(request);
          return {
            data: {
              data: mockResponse,
              usage: {
                tokens: 300,
                cost: 0.009,
              },
            }
          };
        }
      },
      invalidatesTags: ['Usage'],
    }),

    // Get current usage statistics
    getUsage: builder.query<UsageStats, void>({
      queryFn: async () => {
        try {
          if (mockClaudeService.shouldUseMock()) {
            const mockResponse = await mockClaudeService.getUsage();
            return { data: mockResponse };
          }

          const apiKey = import.meta.env.VITE_CLAUDE_API_KEY;
          if (!apiKey) {
            const mockResponse = await mockClaudeService.getUsage();
            return { data: mockResponse };
          }

          const response = await fetch(`${CLAUDE_API_BASE_URL}/${API_VERSION}/usage`, {
            headers: {
              'authorization': `Bearer ${apiKey}`,
              'content-type': 'application/json',
            },
          });

          if (!response.ok) {
            throw new Error('Failed to fetch usage stats');
          }

          const data = await response.json();
          return { data };
        } catch (error) {
          console.warn('Failed to fetch usage stats, using mock:', error);
          const mockResponse = await mockClaudeService.getUsage();
          return { data: mockResponse };
        }
      },
      providesTags: ['Usage'],
    }),

    // Get rate limit information
    getRateLimit: builder.query<RateLimitInfo, void>({
      queryFn: async () => {
        try {
          if (mockClaudeService.shouldUseMock()) {
            const mockResponse = await mockClaudeService.getRateLimit();
            return { data: mockResponse };
          }

          const apiKey = import.meta.env.VITE_CLAUDE_API_KEY;
          if (!apiKey) {
            const mockResponse = await mockClaudeService.getRateLimit();
            return { data: mockResponse };
          }

          const response = await fetch(`${CLAUDE_API_BASE_URL}/${API_VERSION}/rate-limit`, {
            headers: {
              'authorization': `Bearer ${apiKey}`,
              'content-type': 'application/json',
            },
          });

          if (!response.ok) {
            throw new Error('Failed to fetch rate limit info');
          }

          const data = await response.json();
          return { data };
        } catch (error) {
          console.warn('Failed to fetch rate limit info, using mock:', error);
          const mockResponse = await mockClaudeService.getRateLimit();
          return { data: mockResponse };
        }
      },
    }),

    // Validate API key and connection
    validateConnection: builder.query<{ status: string; model: string }, void>({
      queryFn: async () => {
        try {
          if (mockClaudeService.shouldUseMock()) {
            const mockResponse = await mockClaudeService.validateConnection();
            return { data: mockResponse };
          }

          const apiKey = import.meta.env.VITE_CLAUDE_API_KEY;
          if (!apiKey) {
            const mockResponse = await mockClaudeService.validateConnection();
            return { data: mockResponse };
          }

          const response = await fetch(`${CLAUDE_API_BASE_URL}/${API_VERSION}/validate`, {
            headers: {
              'authorization': `Bearer ${apiKey}`,
              'content-type': 'application/json',
            },
          });

          if (!response.ok) {
            throw new Error('Connection validation failed');
          }

          const data = await response.json();
          return { data };
        } catch (error) {
          console.warn('Connection validation failed, using mock:', error);
          const mockResponse = await mockClaudeService.validateConnection();
          return { data: mockResponse };
        }
      },
    }),
  }),
});

// Helper function to calculate cost based on token usage
function calculateCost(usage: any): number {
  if (!usage) return 0;

  // Claude pricing (approximate, as of 2024)
  const INPUT_COST_PER_TOKEN = 0.000003; // $3 per 1M input tokens
  const OUTPUT_COST_PER_TOKEN = 0.000015; // $15 per 1M output tokens

  const inputCost = (usage.input_tokens || 0) * INPUT_COST_PER_TOKEN;
  const outputCost = (usage.output_tokens || 0) * OUTPUT_COST_PER_TOKEN;

  return inputCost + outputCost;
}

export const {
  useAnalyzeImageMutation,
  useRefineDesignMutation,
  useGetUsageQuery,
  useGetRateLimitQuery,
  useValidateConnectionQuery,
} = claudeApiService;