/**
 * Mock Claude API service for development and fallback
 * Provides realistic mock responses when Claude API is unavailable
 */

import type {
  ImageAnalysisRequest,
  ImageAnalysisResponse,
  AIRefinementRequest,
  AIRefinementResponse,
  BoxParams,
  UsageStats,
  RateLimitInfo,
} from '@/types/boxParams';

// Mock responses with realistic data
const mockImageAnalysisResponse: ImageAnalysisResponse = {
  confidence: 0.85,
  reasoning: "Based on the image analysis, I can identify a rectangular box structure with visible wood grain texture. The proportions suggest standard laser-cut dimensions suitable for small storage or decorative purposes.",
  suggestedParams: {
    // Basic geometry
    width: 100,
    height: 60,
    depth: 80,

    // Material properties
    material: {
      type: 'plywood',
      thickness: 3,
      kerf: 0.15,
      density: 600,
    },

    // Joint configuration
    joints: {
      type: 'finger',
      fingerWidth: 10,
      fingerCount: 8,
      cornerStyle: 'rounded',
      tolerance: 0.1,
    },

    // Lid configuration
    lid: {
      enabled: true,
      type: 'hinged',
      hingeSide: 'back',
      overhang: 2,
      thickness: 3,
    },

    // Advanced features
    engraving: {
      enabled: false,
      text: '',
      font: 'Arial',
      size: 12,
      depth: 0.5,
      position: { x: 50, y: 30 },
    },

    ventilation: {
      enabled: false,
      pattern: 'circles',
      size: 3,
      spacing: 10,
      faces: ['front'],
    },

    handles: {
      enabled: false,
      type: 'cutout',
      size: { width: 30, height: 15 },
      position: { x: 50, y: 30 },
    },

    feet: {
      enabled: false,
      type: 'rubber',
      height: 5,
      diameter: 10,
      count: 4,
    },

    // Optimization
    optimization: {
      materialEfficiency: true,
      minimizeWaste: true,
      packingDensity: 0.85,
      sheetSize: { width: 600, height: 400 },
    },
  } as BoxParams,
  extractedFeatures: [
    'Rectangular geometry detected',
    'Wood material identified',
    'Clean edges suitable for finger joints',
    'Standard proportions for small box',
  ],
  processingTime: Date.now(),
};

const mockRefinementResponse: AIRefinementResponse = {
  confidence: 0.9,
  refinedParams: mockImageAnalysisResponse.suggestedParams,
  explanation: "Based on your feedback, I've adjusted the dimensions to better match your requirements. The finger joint count has been optimized for the new width, and material thickness has been updated for better structural integrity.",
  changesApplied: [
    'Increased width from 100mm to 120mm',
    'Adjusted finger joint count from 8 to 10',
    'Updated material thickness to 4mm for better strength',
    'Enabled rounded corners for smoother finish',
  ],
  reasoning: "The modifications improve both structural integrity and aesthetic appeal while maintaining efficient material usage.",
};

const mockUsageStats: UsageStats = {
  tokensUsed: 1250,
  tokensRemaining: 8750,
  requestsToday: 3,
  requestsThisMonth: 25,
  estimatedCost: 0.03,
  billingPeriod: {
    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
    end: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(),
  },
};

const mockRateLimitInfo: RateLimitInfo = {
  requestsRemaining: 97,
  requestsResetTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  tokensRemaining: 8750,
  tokensResetTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
};

/**
 * Mock Claude API service that simulates real API responses
 */
export class MockClaudeService {
  private isEnabled: boolean;

  constructor() {
    this.isEnabled = import.meta.env.VITE_USE_MOCK_API === 'true' || !import.meta.env.VITE_CLAUDE_API_KEY;
  }

  /**
   * Check if mock service should be used
   */
  shouldUseMock(): boolean {
    return this.isEnabled;
  }

  /**
   * Mock image analysis with realistic delay
   */
  async analyzeImage(request: ImageAnalysisRequest): Promise<ImageAnalysisResponse> {
    // Simulate API delay
    await this.simulateDelay(1500, 3000);

    // Generate variations based on request
    const response = { ...mockImageAnalysisResponse };

    if (request.analysisType === 'quick') {
      response.confidence = 0.75;
      response.reasoning = "Quick analysis completed. For more detailed parameters, consider using detailed analysis mode.";
    }

    if (request.userPrompt?.toLowerCase().includes('small')) {
      response.suggestedParams.width = 60;
      response.suggestedParams.height = 40;
      response.suggestedParams.depth = 50;
    } else if (request.userPrompt?.toLowerCase().includes('large')) {
      response.suggestedParams.width = 200;
      response.suggestedParams.height = 120;
      response.suggestedParams.depth = 150;
    }

    return response;
  }

  /**
   * Mock design refinement
   */
  async refineDesign(request: AIRefinementRequest): Promise<AIRefinementResponse> {
    await this.simulateDelay(1000, 2000);

    const response = { ...mockRefinementResponse };
    response.refinedParams = { ...request.currentParams };

    // Apply mock refinements based on feedback
    if (request.userFeedback.toLowerCase().includes('bigger') || request.userFeedback.toLowerCase().includes('larger')) {
      response.refinedParams.width *= 1.2;
      response.refinedParams.height *= 1.2;
      response.refinedParams.depth *= 1.2;
      response.changesApplied = ['Increased all dimensions by 20%'];
    }

    if (request.userFeedback.toLowerCase().includes('smaller')) {
      response.refinedParams.width *= 0.8;
      response.refinedParams.height *= 0.8;
      response.refinedParams.depth *= 0.8;
      response.changesApplied = ['Decreased all dimensions by 20%'];
    }

    if (request.userFeedback.toLowerCase().includes('thicker')) {
      response.refinedParams.material.thickness = Math.min(10, response.refinedParams.material.thickness + 1);
      response.changesApplied = [...response.changesApplied, 'Increased material thickness'];
    }

    return response;
  }

  /**
   * Mock usage statistics
   */
  async getUsage(): Promise<UsageStats> {
    await this.simulateDelay(300, 600);
    return mockUsageStats;
  }

  /**
   * Mock rate limit info
   */
  async getRateLimit(): Promise<RateLimitInfo> {
    await this.simulateDelay(200, 400);
    return mockRateLimitInfo;
  }

  /**
   * Mock connection validation
   */
  async validateConnection(): Promise<{ status: string; model: string }> {
    await this.simulateDelay(500, 1000);
    return {
      status: 'mock_connection_active',
      model: 'claude-3-5-sonnet-mock'
    };
  }

  /**
   * Simulate realistic API delay
   */
  private async simulateDelay(min: number, max: number): Promise<void> {
    const delay = Math.random() * (max - min) + min;
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  /**
   * Generate mock error for testing error handling
   */
  generateMockError(type: 'rate_limit' | 'invalid_key' | 'network' | 'parsing'): Error {
    switch (type) {
      case 'rate_limit':
        return new Error('Rate limit exceeded. Please try again later.');
      case 'invalid_key':
        return new Error('Invalid API key. Please check your configuration.');
      case 'network':
        return new Error('Network error. Please check your connection.');
      case 'parsing':
        return new Error('Failed to parse API response.');
      default:
        return new Error('Unknown API error');
    }
  }
}

export const mockClaudeService = new MockClaudeService();