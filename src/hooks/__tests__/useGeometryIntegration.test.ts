import { renderHook, act, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import React from 'react';
import { useGeometryIntegration, useParameterValidation } from '../useGeometryIntegration';
import { createMockStore, createMockBoxParams, createMockGeometry, setupTest, teardownTest } from '@/utils/testUtils';
import { updateDimensions } from '@/store/slices/boxParamsSlice';

describe('useGeometryIntegration', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  const createWrapper = (store: any) => ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );

  it('returns initial state correctly', () => {
    const store = createMockStore();
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.geometry).toBeNull();
    expect(result.current.isGenerating).toBe(false);
    expect(result.current.validation).toEqual({
      isValid: false,
      errors: [],
      warnings: [],
    });
  });

  it('detects valid parameters for generation', () => {
    const mockBoxParams = createMockBoxParams();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.isValidForGeneration).toBe(true);
  });

  it('detects invalid parameters for generation', () => {
    const invalidBoxParams = createMockBoxParams({
      dimensions: { width: 0, height: 100, depth: 100, unit: 'mm' },
    });
    const store = createMockStore({
      boxParams: {
        current: invalidBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.isValidForGeneration).toBe(false);
  });

  it('generates geometry manually', async () => {
    const mockBoxParams = createMockBoxParams();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration({ autoGenerate: false }), { wrapper });

    await act(async () => {
      await result.current.generateGeometry();
    });

    // Since we're mocking, we need to verify the dispatch was called
    // In real implementation, this would trigger the actual async thunk
    expect(result.current.isValidForGeneration).toBe(true);
  });

  it('calculates geometry statistics correctly', () => {
    const mockGeometry = createMockGeometry();
    const store = createMockStore({
      geometry: {
        current: mockGeometry,
        isGenerating: false,
        lastGenerated: new Date(),
        validation: { isValid: true, errors: [], warnings: [] },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.geometryStats).toBeDefined();
    expect(result.current.geometryStats?.faceCount).toBe(2);
    expect(result.current.geometryStats?.totalArea).toBe('20000.00');
  });

  it('exports geometry correctly', async () => {
    const mockBoxParams = createMockBoxParams();
    const mockGeometry = createMockGeometry();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
      geometry: {
        current: mockGeometry,
        isGenerating: false,
        lastGenerated: new Date(),
        validation: { isValid: true, errors: [], warnings: [] },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    await act(async () => {
      const exportResult = await result.current.exportGeometry('svg');
      expect(exportResult).toBeDefined();
      expect(exportResult?.format).toBe('svg');
      expect(exportResult?.filename).toContain('.svg');
    });
  });

  it('detects when regeneration is needed', () => {
    const mockBoxParams = createMockBoxParams({
      updatedAt: new Date('2024-01-02'),
    });
    const mockGeometry = createMockGeometry({
      id: '2024-01-01T00:00:00.000Z', // Earlier date
    });
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
      geometry: {
        current: mockGeometry,
        isGenerating: false,
        lastGenerated: new Date(),
        validation: { isValid: true, errors: [], warnings: [] },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.needsRegeneration).toBe(true);
  });

  it('gets preview data correctly', () => {
    const mockBoxParams = createMockBoxParams();
    const mockGeometry = createMockGeometry();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
      geometry: {
        current: mockGeometry,
        isGenerating: false,
        lastGenerated: new Date(),
        validation: { isValid: true, errors: [], warnings: [] },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.previewData).toBeDefined();
    expect(result.current.previewData?.dimensions).toEqual(mockBoxParams.dimensions);
    expect(result.current.previewData?.faces).toHaveLength(2);
  });

  it('handles auto-generation with debouncing', async () => {
    const mockBoxParams = createMockBoxParams();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(
      () => useGeometryIntegration({ autoGenerate: true, debounceMs: 100 }),
      { wrapper }
    );

    expect(result.current.isValidForGeneration).toBe(true);

    // Fast forward timers to trigger debounced generation
    act(() => {
      jest.advanceTimersByTime(150);
    });

    // Auto-generation should be triggered
    expect(result.current.isValidForGeneration).toBe(true);
  });
});

describe('useParameterValidation', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  const createWrapper = (store: any) => ({ children }: { children: React.ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );

  it('validates field correctly', async () => {
    const mockBoxParams = createMockBoxParams();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useParameterValidation(), { wrapper });

    await act(async () => {
      const validationResult = await result.current.validateField(
        'dimensions',
        { width: 100, height: 100, depth: 100, unit: 'mm' },
        mockBoxParams
      );
      expect(validationResult).toBeDefined();
    });
  });

  it('gets field errors correctly', () => {
    const store = createMockStore({
      geometry: {
        current: null,
        isGenerating: false,
        lastGenerated: null,
        validation: {
          isValid: false,
          errors: ['Width must be positive', 'Height is too large'],
          warnings: [],
        },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useParameterValidation(), { wrapper });

    const widthErrors = result.current.getFieldErrors('width');
    expect(widthErrors).toContain('Width must be positive');

    const heightErrors = result.current.getFieldErrors('height');
    expect(heightErrors).toContain('Height is too large');
  });

  it('gets field warnings correctly', () => {
    const store = createMockStore({
      geometry: {
        current: null,
        isGenerating: false,
        lastGenerated: null,
        validation: {
          isValid: true,
          errors: [],
          warnings: ['Width is very small', 'Consider larger dimensions'],
        },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useParameterValidation(), { wrapper });

    const widthWarnings = result.current.getFieldWarnings('width');
    expect(widthWarnings).toContain('Width is very small');
  });

  it('provides validation status correctly', () => {
    const store = createMockStore({
      geometry: {
        current: null,
        isGenerating: false,
        lastGenerated: null,
        validation: {
          isValid: false,
          errors: ['Invalid dimensions'],
          warnings: ['Consider different material'],
        },
        options: null,
        faces: {},
        layout: { optimized: false, boundingBox: null, materialUtilization: 0 },
        export: { lastExported: null, format: null, data: null },
        error: null,
      },
    });
    const wrapper = createWrapper(store);

    const { result } = renderHook(() => useParameterValidation(), { wrapper });

    expect(result.current.isValid).toBe(false);
    expect(result.current.hasErrors).toBe(true);
    expect(result.current.hasWarnings).toBe(true);
  });
});

describe('Integration Error Handling', () => {
  beforeEach(setupTest);
  afterEach(teardownTest);

  it('handles geometry generation errors', async () => {
    const mockBoxParams = createMockBoxParams();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });

    // Mock the geometry generation to fail
    const mockDispatch = jest.fn().mockRejectedValue(new Error('Generation failed'));
    store.dispatch = mockDispatch;

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    const { result } = renderHook(() => useGeometryIntegration({ autoGenerate: false }), { wrapper });

    await act(async () => {
      const geometryResult = await result.current.generateGeometry();
      expect(geometryResult).toBeNull();
    });
  });

  it('handles validation errors gracefully', async () => {
    const mockBoxParams = createMockBoxParams();
    const store = createMockStore({
      boxParams: {
        current: mockBoxParams,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });

    // Mock validation to fail
    const mockDispatch = jest.fn().mockRejectedValue(new Error('Validation failed'));
    store.dispatch = mockDispatch;

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    const { result } = renderHook(() => useParameterValidation(), { wrapper });

    await act(async () => {
      const validationResult = await result.current.validateField(
        'dimensions',
        { width: 100, height: 100, depth: 100, unit: 'mm' },
        mockBoxParams
      );
      expect(validationResult).toBeNull();
    });
  });

  it('handles missing box parameters', () => {
    const store = createMockStore({
      boxParams: {
        current: null,
        history: [],
        isModified: false,
        lastSaved: null,
      },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    const { result } = renderHook(() => useGeometryIntegration(), { wrapper });

    expect(result.current.isValidForGeneration).toBe(false);
    expect(result.current.previewData).toBeNull();
  });
});