import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { claudeApiService } from '@/store/api/claudeApiService';
import uiReducer from '@/store/slices/uiSlice';
import ImageUpload from '../ImageUpload';
import '@testing-library/jest-dom';

// Mock store for testing
const createTestStore = () => {
  return configureStore({
    reducer: {
      ui: uiReducer,
      [claudeApiService.reducerPath]: claudeApiService.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(claudeApiService.middleware),
  });
};

// Mock file reader
const mockFileReader = {
  readAsDataURL: jest.fn(),
  onload: jest.fn(),
  onerror: jest.fn(),
  onprogress: jest.fn(),
  result: 'data:image/jpeg;base64,mockbase64data',
};

// @ts-ignore
global.FileReader = jest.fn(() => mockFileReader);

describe('ImageUpload Component', () => {
  let store: ReturnType<typeof createTestStore>;
  const mockOnImageAnalyze = jest.fn();

  beforeEach(() => {
    store = createTestStore();
    jest.clearAllMocks();
  });

  const renderComponent = (props = {}) => {
    // Set initial state to show upload modal
    store.dispatch({ type: 'ui/setImageUploadOpen', payload: true });

    return render(
      <Provider store={store}>
        <ImageUpload onImageAnalyze={mockOnImageAnalyze} {...props} />
      </Provider>
    );
  };

  test('renders upload modal when open', () => {
    renderComponent();

    expect(screen.getByText('Upload Image for AI Analysis')).toBeInTheDocument();
    expect(screen.getByText('Drop your image here or click to browse')).toBeInTheDocument();
  });

  test('does not render when modal is closed', () => {
    store = createTestStore();
    // Don't set upload modal to open

    render(
      <Provider store={store}>
        <ImageUpload onImageAnalyze={mockOnImageAnalyze} />
      </Provider>
    );

    expect(screen.queryByText('Upload Image for AI Analysis')).not.toBeInTheDocument();
  });

  test('handles file selection', async () => {
    renderComponent();

    const file = new File(['mock content'], 'test-image.jpg', { type: 'image/jpeg' });
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;

    // Mock FileReader behavior
    mockFileReader.readAsDataURL.mockImplementation(() => {
      mockFileReader.onload({ target: { result: 'data:image/jpeg;base64,mockbase64data' } });
    });

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockFileReader.readAsDataURL).toHaveBeenCalledWith(file);
    });
  });

  test('rejects invalid file types', () => {
    renderComponent();

    const invalidFile = new File(['mock content'], 'test.txt', { type: 'text/plain' });
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;

    fireEvent.change(input, { target: { files: [invalidFile] } });

    // Should show error notification (would need to check Redux state)
    const state = store.getState();
    expect(state.ui.notifications).toHaveLength(1);
    expect(state.ui.notifications[0].type).toBe('error');
  });

  test('rejects files that are too large', () => {
    renderComponent({ maxFileSize: 1 }); // 1MB limit

    // Create a mock file that's too large (2MB)
    const largeFile = new File(['x'.repeat(2 * 1024 * 1024)], 'large-image.jpg', {
      type: 'image/jpeg'
    });

    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [largeFile] } });

    const state = store.getState();
    expect(state.ui.notifications).toHaveLength(1);
    expect(state.ui.notifications[0].type).toBe('error');
    expect(state.ui.notifications[0].title).toBe('File Too Large');
  });

  test('handles drag and drop', () => {
    renderComponent();

    const dropzone = screen.getByText('Drop your image here or click to browse').closest('div');
    const file = new File(['mock content'], 'test-image.jpg', { type: 'image/jpeg' });

    // Mock DataTransfer
    const mockDataTransfer = {
      files: [file],
    };

    fireEvent.drop(dropzone!, { dataTransfer: mockDataTransfer });

    expect(mockFileReader.readAsDataURL).toHaveBeenCalledWith(file);
  });

  test('calls onImageAnalyze when analyze button is clicked', async () => {
    renderComponent();

    // First, simulate successful file upload
    store.dispatch({
      type: 'ui/setImagePreview',
      payload: 'data:image/jpeg;base64,mockbase64data'
    });

    // Force re-render to show analyze button
    const { rerender } = renderComponent();

    const analyzeButton = screen.getByText('Analyze Image');
    fireEvent.click(analyzeButton);

    expect(mockOnImageAnalyze).toHaveBeenCalledWith('mockbase64data', 'auto');
  });

  test('closes modal when close button is clicked', () => {
    renderComponent();

    const closeButton = screen.getByLabelText('Close');
    fireEvent.click(closeButton);

    const state = store.getState();
    expect(state.ui.isImageUploadOpen).toBe(false);
  });

  test('updates analysis type selection', () => {
    renderComponent();

    // First set an image preview
    store.dispatch({
      type: 'ui/setImagePreview',
      payload: 'data:image/jpeg;base64,mockbase64data'
    });

    const { rerender } = renderComponent();

    const select = screen.getByDisplayValue('Auto-detect');
    fireEvent.change(select, { target: { value: 'sketch' } });

    expect(select).toHaveValue('sketch');
  });
});

describe('ImageUpload Error Handling', () => {
  let store: ReturnType<typeof createTestStore>;
  const mockOnImageAnalyze = jest.fn();

  beforeEach(() => {
    store = createTestStore();
    jest.clearAllMocks();
  });

  test('handles file reader error', () => {
    store.dispatch({ type: 'ui/setImageUploadOpen', payload: true });

    render(
      <Provider store={store}>
        <ImageUpload onImageAnalyze={mockOnImageAnalyze} />
      </Provider>
    );

    const file = new File(['mock content'], 'test-image.jpg', { type: 'image/jpeg' });
    const input = screen.getByRole('textbox', { hidden: true }) as HTMLInputElement;

    // Mock FileReader error
    mockFileReader.readAsDataURL.mockImplementation(() => {
      mockFileReader.onerror();
    });

    fireEvent.change(input, { target: { files: [file] } });

    const state = store.getState();
    expect(state.ui.notifications).toHaveLength(1);
    expect(state.ui.notifications[0].type).toBe('error');
  });
});