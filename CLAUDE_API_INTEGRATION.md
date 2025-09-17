# Claude API Integration System

This document describes the Claude API integration system implemented for the Epic Interactive Laser Box Generator, which enables AI-powered image-to-design conversion and intelligent design refinement.

## Overview

The Claude API integration provides:
- **Image Analysis**: Upload sketches, photos, or technical drawings to extract box parameters
- **Design Refinement**: Natural language feedback to improve existing designs
- **Cost Management**: Real-time usage tracking and budget controls
- **Error Handling**: Comprehensive error recovery and user-friendly messaging

## Architecture

### Core Components

#### 1. Redux Store & API Service (`/src/store/`)
- **`claudeApiService.ts`**: RTK Query API service for Claude interactions
- **`boxParamsSlice.ts`**: Box parameter state management
- **`uiSlice.ts`**: UI state for modals, loading, and notifications
- **`usageSlice.ts`**: Usage tracking and cost management

#### 2. UI Components (`/src/components/`)
- **`ImageUpload.tsx`**: Drag-and-drop image upload with validation
- **`AIAnalysisWorkflow.tsx`**: Main image analysis workflow
- **`AIRefinementInterface.tsx`**: Design refinement with natural language
- **`CostManagement.tsx`**: Usage monitoring and budget controls
- **`NotificationSystem.tsx`**: Global notification system

#### 3. Type Definitions (`/src/types/`)
- **`boxParams.ts`**: Complete TypeScript definitions for all API types

#### 4. Services (`/src/services/`)
- **`errorHandler.ts`**: Comprehensive error mapping and retry logic

#### 5. Validation (`/src/utils/`)
- **`validation.ts`**: Box parameter validation with cross-field checks

## Features

### Image Upload & Analysis

```typescript
// Supported image types
const SUPPORTED_FORMATS = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_MB = 20;

// Analysis types
type AnalysisType = 'sketch' | 'photo' | 'technical_drawing' | 'auto';
```

**Features:**
- Drag-and-drop file upload
- Automatic format validation
- File size checking
- Progress tracking
- Auto-detection of analysis type
- Custom user prompts

### AI Analysis Workflow

The system processes images through Claude's vision capabilities to extract:

1. **Dimensions** with units detection
2. **Material properties** based on visual cues
3. **Joint types** and specifications
4. **Lid configurations**
5. **Engraving elements**

**Response Structure:**
```typescript
interface ImageAnalysisResponse {
  suggestedParams: Partial<BoxParams>;
  insights: AIInsight[];
  confidence: number; // 0-1
  alternativeDesigns?: Partial<BoxParams>[];
  processingTime: number;
}
```

### Design Refinement

Natural language refinement allows users to:
- Adjust dimensions: "Make it 20% larger"
- Optimize materials: "Use thinner plywood"
- Modify joints: "Simplify the finger joints"
- Add features: "Include space for a logo"

**Refinement Types:**
- `dimension`: Size and proportion changes
- `material`: Material property adjustments
- `joint`: Connection method modifications
- `engraving`: Decorative element additions
- `general`: Overall design improvements

### Cost Management

**Real-time Tracking:**
- Token usage monitoring
- Cost estimation (per request)
- Daily and monthly limits
- Budget alerts at 80% threshold

**Rate Limiting:**
- API rate limit monitoring
- Automatic retry with exponential backoff
- User-configurable daily image limits

**Budget Controls:**
```typescript
interface UsageStats {
  imagesAnalyzed: number;
  refinementsProcessed: number;
  tokensUsed: number;
  costEstimate: number;
  resetDate: Date;
}
```

### Error Handling

**Comprehensive Error Types:**
- Network and connection errors
- Authentication issues
- Rate limiting
- Content filtering
- Image processing failures
- Response parsing errors

**Error Recovery:**
- Automatic retry for transient errors
- Exponential backoff for rate limits
- User-friendly error messages
- Graceful degradation

**Example Error Handling:**
```typescript
const error = mapError(apiError);
const notification = createErrorNotification(error);

if (shouldLogError(error)) {
  // Log for monitoring
  console.error('Critical API Error:', error);
}
```

## Configuration

### Environment Variables

```bash
# Claude API Configuration
VITE_CLAUDE_API_URL=https://api.anthropic.com
VITE_CLAUDE_API_KEY=your_api_key_here

# Optional: Custom API endpoint
VITE_CLAUDE_API_URL=/api/claude  # For proxy setup
```

### Default Settings

```typescript
const DEFAULT_SETTINGS = {
  monthlyBudget: 50,        // $50/month
  dailyImageLimit: 20,      // 20 images/day
  maxFileSize: 20,          // 20MB
  retryAttempts: 3,         // API retry count
  retryDelay: 1000,         // 1 second base delay
};
```

## Usage Examples

### Basic Image Analysis

```typescript
import { useAnalyzeImageMutation } from '@/store/api/claudeApiService';

const [analyzeImage, { isLoading }] = useAnalyzeImageMutation();

const handleAnalysis = async (imageData: string) => {
  try {
    const response = await analyzeImage({
      imageData,
      analysisType: 'auto',
      userPrompt: 'Focus on the joint details'
    }).unwrap();

    console.log('Analysis:', response.data);
  } catch (error) {
    console.error('Analysis failed:', error);
  }
};
```

### Design Refinement

```typescript
import { useRefineDesignMutation } from '@/store/api/claudeApiService';

const [refineDesign] = useRefineDesignMutation();

const handleRefinement = async () => {
  const response = await refineDesign({
    currentParams: boxParams,
    userFeedback: "Make it more suitable for beginners",
    refinementType: 'general'
  }).unwrap();

  // Apply suggestions
  dispatch(applyAISuggestions(response.data.refinedParams));
};
```

### Cost Monitoring

```typescript
import { useGetUsageQuery } from '@/store/api/claudeApiService';

const { data: usage } = useGetUsageQuery();

if (usage && usage.costEstimate > budget * 0.8) {
  showBudgetAlert();
}
```

## Testing

The system includes comprehensive tests:

### Component Tests
- Image upload validation
- File handling and drag-and-drop
- Error state handling
- User interaction flows

### Validation Tests
- Box parameter validation rules
- Cross-field validation
- Unit conversion
- Edge case handling

### API Integration Tests
- Mock API responses
- Error condition simulation
- State management verification

**Running Tests:**
```bash
npm test                    # Run all tests
npm run test:coverage      # Run with coverage
npm run test:watch         # Watch mode
```

## Best Practices

### API Usage
1. **Validate inputs** before sending to Claude API
2. **Handle rate limits** gracefully
3. **Cache responses** when appropriate
4. **Monitor costs** proactively

### Error Handling
1. **Provide clear user feedback** for all error states
2. **Log critical errors** for monitoring
3. **Implement retry logic** for transient failures
4. **Graceful degradation** when services are unavailable

### Performance
1. **Optimize image sizes** before upload
2. **Use loading states** for better UX
3. **Implement request cancellation** for navigation
4. **Monitor memory usage** with large files

## Security Considerations

1. **API Key Management**: Store keys securely, never in client code
2. **Input Validation**: Validate all user inputs before processing
3. **File Upload Security**: Verify file types and sizes
4. **Rate Limiting**: Implement both client and server-side limits
5. **Error Information**: Don't expose sensitive error details to users

## Future Enhancements

### Planned Features
- [ ] Batch image processing
- [ ] Design template library
- [ ] Advanced visualization options
- [ ] Export format optimization
- [ ] Multi-language support

### API Improvements
- [ ] Streaming responses for large analyses
- [ ] Background processing queue
- [ ] Enhanced caching strategies
- [ ] Webhook integration for long-running tasks

## Troubleshooting

### Common Issues

**Authentication Errors:**
- Verify API key configuration
- Check API key permissions
- Ensure proper headers are sent

**Rate Limiting:**
- Implement exponential backoff
- Monitor usage patterns
- Consider API tier upgrades

**Image Upload Failures:**
- Check file size limits
- Verify supported formats
- Test network connectivity

**Parsing Errors:**
- Validate Claude response format
- Handle malformed JSON gracefully
- Implement fallback parsing

### Debug Mode

Enable debug logging:
```typescript
localStorage.setItem('CLAUDE_DEBUG', 'true');
```

This enables detailed logging for:
- API request/response data
- Error details and stack traces
- Performance metrics
- State transitions

## Contributing

When contributing to the Claude API integration:

1. **Follow TypeScript best practices**
2. **Add comprehensive tests** for new features
3. **Update documentation** for API changes
4. **Consider backward compatibility**
5. **Test error scenarios** thoroughly

## License

This Claude API integration is part of the Epic Interactive Laser Box Generator project and follows the same licensing terms.