import React, { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import userEvent from '@testing-library/user-event';
import { claudeApiService } from '@/store/api/claudeApiService';
import boxParamsReducer from '@/store/slices/boxParamsSlice';
import geometryReducer from '@/store/slices/geometrySlice';
import uiReducer from '@/store/slices/uiSlice';
import usageReducer from '@/store/slices/usageSlice';
import historyReducer from '@/store/slices/historySlice';
import projectsReducer from '@/store/slices/projectsSlice';
import type { RootState } from '@/store';
import type { BoxParams } from '@/types/boxParams';
import type { BoxGeometry } from '@/types/geometry';

// Mock localStorage for tests
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};
Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});

// Mock window.matchMedia for responsive tests
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(), // deprecated
    removeListener: jest.fn(), // deprecated
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Mock crypto.randomUUID for consistent test IDs
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: jest.fn(() => 'test-uuid-' + Math.random().toString(36).substr(2, 9)),
  },
});

// Test data factories
export const createMockBoxParams = (overrides: Partial<BoxParams> = {}): BoxParams => ({
  id: 'test-box-1',
  name: 'Test Box',
  dimensions: {
    width: 100,
    height: 100,
    depth: 100,
    unit: 'mm',
  },
  material: {
    thickness: 3,
    type: 'plywood',
    kerf: 0.15,
  },
  joints: {
    type: 'finger',
    fingerWidth: 10,
  },
  lid: {
    type: 'removable',
  },
  engravings: [],
  exportFormat: 'svg',
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
  ...overrides,
});

export const createMockGeometry = (overrides: Partial<BoxGeometry> = {}): BoxGeometry => ({
  id: 'test-geometry-1',
  dimensions: {
    width: 100,
    height: 100,
    depth: 100,
  },
  material: {
    thickness: 3,
    kerf: 0.15,
    burn: 0.075,
    minFeatureSize: 1,
  },
  faces: [
    {
      id: 'front',
      type: 'front',
      width: 100,
      height: 100,
      thickness: 3,
      joints: [],
      holes: [],
      engravings: [],
    },
    {
      id: 'back',
      type: 'back',
      width: 100,
      height: 100,
      thickness: 3,
      joints: [],
      holes: [],
      engravings: [],
    },
  ],
  joints: [],
  boundingBox: {
    topLeft: { x: 0, y: 0 },
    width: 200,
    height: 100,
  },
  totalArea: 20000,
  estimatedCutTime: 15,
  ...overrides,
});

// Mock store factory
export const createMockStore = (initialState: Partial<RootState> = {}) => {
  const store = configureStore({
    reducer: {
      boxParams: boxParamsReducer,
      geometry: geometryReducer,
      ui: uiReducer,
      usage: usageReducer,
      history: historyReducer,
      projects: projectsReducer,
      [claudeApiService.reducerPath]: claudeApiService.reducer,
    },
    preloadedState: initialState as any,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({
        serializableCheck: {
          ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
          ignoredPaths: [
            'boxParams.current.createdAt',
            'boxParams.current.updatedAt',
            'geometry.lastGenerated',
            'geometry.export.lastExported',
            'history.entries',
            'history.lastAutoSave',
            'projects.current',
            'projects.library',
            'projects.lastAutoSave'
          ],
        },
      }).concat(claudeApiService.middleware),
  });

  setupListeners(store.dispatch);
  return store;
};

// Custom render function with Redux provider
interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  initialState?: Partial<RootState>;
  store?: ReturnType<typeof createMockStore>;
}

export const renderWithProvider = (
  ui: ReactElement,
  {
    initialState = {},
    store = createMockStore(initialState),
    ...renderOptions
  }: CustomRenderOptions = {}
) => {
  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    return <Provider store={store}>{children}</Provider>;
  };

  return {
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
    store,
  };
};

// Accessibility test utilities
export const getByLabelText = (container: HTMLElement, text: string) => {
  const element = container.querySelector(`[aria-label="${text}"]`);
  if (!element) {
    throw new Error(`Unable to find element with aria-label: ${text}`);
  }
  return element;
};

export const getByRole = (container: HTMLElement, role: string, options: { name?: string } = {}) => {
  const selector = options.name
    ? `[role="${role}"][aria-label="${options.name}"], [role="${role}"][aria-labelledby*="${options.name}"]`
    : `[role="${role}"]`;

  const element = container.querySelector(selector);
  if (!element) {
    throw new Error(`Unable to find element with role: ${role}${options.name ? ` and name: ${options.name}` : ''}`);
  }
  return element;
};

// Keyboard navigation test utilities
export const pressKey = async (key: string, element?: Element) => {
  const user = userEvent.setup();
  const target = element || document.activeElement || document.body;

  await user.keyboard(`{${key}}`);
};

export const pressKeyCombo = async (keys: string[], element?: Element) => {
  const user = userEvent.setup();
  const combo = keys.join('+');

  await user.keyboard(`{${combo}}`);
};

// Assertion helpers
export const expectFocused = (element: Element) => {
  expect(document.activeElement).toBe(element);
};

export const expectAriaExpanded = (element: Element, expanded: boolean) => {
  expect(element.getAttribute('aria-expanded')).toBe(expanded.toString());
};

export const expectAriaSelected = (element: Element, selected: boolean) => {
  expect(element.getAttribute('aria-selected')).toBe(selected.toString());
};

export const expectAriaDisabled = (element: Element, disabled: boolean) => {
  if (disabled) {
    expect(element.getAttribute('aria-disabled')).toBe('true');
  } else {
    expect(element.getAttribute('aria-disabled')).toBeFalsy();
  }
};

// Mock API responses
export const mockSuccessfulApiResponse = <T>(data: T) => {
  return Promise.resolve({
    data,
    success: true,
    errors: [],
    warnings: [],
  });
};

export const mockFailedApiResponse = (error: string) => {
  return Promise.reject(new Error(error));
};

// Viewport size utilities for responsive testing
export const setViewportSize = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });

  Object.defineProperty(window, 'innerHeight', {
    writable: true,
    configurable: true,
    value: height,
  });

  // Trigger resize event
  window.dispatchEvent(new Event('resize'));
};

export const VIEWPORT_SIZES = {
  mobile: { width: 375, height: 667 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1920, height: 1080 },
};

// Drag and drop test utilities
export const simulateDragStart = async (element: Element, dataTransfer: Record<string, string> = {}) => {
  const user = userEvent.setup();

  const dragStartEvent = new DragEvent('dragstart', {
    bubbles: true,
    cancelable: true,
    dataTransfer: new DataTransfer(),
  });

  // Set data transfer data
  Object.entries(dataTransfer).forEach(([key, value]) => {
    dragStartEvent.dataTransfer?.setData(key, value);
  });

  element.dispatchEvent(dragStartEvent);
};

export const simulateDrop = async (element: Element, dataTransfer: Record<string, string> = {}) => {
  const dropEvent = new DragEvent('drop', {
    bubbles: true,
    cancelable: true,
    dataTransfer: new DataTransfer(),
  });

  // Set data transfer data
  Object.entries(dataTransfer).forEach(([key, value]) => {
    dropEvent.dataTransfer?.setData(key, value);
  });

  element.dispatchEvent(dropEvent);
};

// Time utilities for testing debounced functions
export const advanceTimers = (ms: number) => {
  jest.advanceTimersByTime(ms);
};

export const runAllTimers = () => {
  jest.runAllTimers();
};

// Setup and teardown utilities
export const setupTest = () => {
  // Clear all mocks
  jest.clearAllMocks();
  localStorageMock.clear();

  // Reset DOM
  document.body.innerHTML = '';

  // Use fake timers
  jest.useFakeTimers();
};

export const teardownTest = () => {
  // Restore real timers
  jest.useRealTimers();

  // Clear all mocks
  jest.clearAllMocks();

  // Reset localStorage mock
  localStorageMock.getItem.mockReset();
  localStorageMock.setItem.mockReset();
  localStorageMock.removeItem.mockReset();
  localStorageMock.clear.mockReset();
};

// Export commonly used testing library functions
export * from '@testing-library/react';
export { userEvent };