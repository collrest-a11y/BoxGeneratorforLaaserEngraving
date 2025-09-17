import React, { useCallback, useState, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  setImageUploadOpen,
  setUploadProgress,
  setImagePreview,
  addNotification,
} from '@/store/slices/uiSlice';
import { ErrorCode, mapError } from '@/services/errorHandler';
import './ImageUpload.css';

interface ImageUploadProps {
  onImageAnalyze: (imageData: string, analysisType: 'sketch' | 'photo' | 'technical_drawing' | 'auto') => void;
  maxFileSize?: number; // in MB
  acceptedFormats?: string[];
}

const SUPPORTED_FORMATS = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_MB = 20;

export const ImageUpload: React.FC<ImageUploadProps> = ({
  onImageAnalyze,
  maxFileSize = MAX_FILE_SIZE_MB,
  acceptedFormats = SUPPORTED_FORMATS,
}) => {
  const dispatch = useAppDispatch();
  const { isImageUploadOpen, uploadProgress, imagePreview } = useAppSelector(state => state.ui);

  const [isDragOver, setIsDragOver] = useState(false);
  const [analysisType, setAnalysisType] = useState<'sketch' | 'photo' | 'technical_drawing' | 'auto'>('auto');
  const [userPrompt, setUserPrompt] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return;

    const file = files[0];

    // Validate file type
    if (!acceptedFormats.includes(file.type)) {
      dispatch(addNotification({
        type: 'error',
        title: 'Invalid File Format',
        message: `Please upload an image in one of these formats: ${acceptedFormats.map(f => f.split('/')[1].toUpperCase()).join(', ')}`,
        autoHide: true,
      }));
      return;
    }

    // Validate file size
    if (file.size > maxFileSize * 1024 * 1024) {
      dispatch(addNotification({
        type: 'error',
        title: 'File Too Large',
        message: `Image must be smaller than ${maxFileSize}MB. Current size: ${(file.size / 1024 / 1024).toFixed(1)}MB`,
        autoHide: true,
      }));
      return;
    }

    processFile(file);
  }, [acceptedFormats, maxFileSize, dispatch]);

  const processFile = useCallback(async (file: File) => {
    try {
      dispatch(setUploadProgress(0));

      // Create file reader to convert to base64
      const reader = new FileReader();

      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          // Extract base64 data (remove data:image/jpeg;base64, prefix)
          const base64Data = result.split(',')[1];
          dispatch(setImagePreview(result));
          dispatch(setUploadProgress(100));

          // Auto-detect analysis type based on file characteristics
          const detectedType = detectAnalysisType(file, result);
          setAnalysisType(detectedType);
        }
      };

      reader.onerror = () => {
        const error = mapError({ code: ErrorCode.IMAGE_PROCESSING_FAILED, message: 'Failed to read image file' });
        dispatch(addNotification({
          type: 'error',
          title: 'Upload Error',
          message: error.message,
          autoHide: true,
        }));
      };

      reader.onprogress = (event) => {
        if (event.lengthComputable) {
          const progress = (event.loaded / event.total) * 100;
          dispatch(setUploadProgress(progress));
        }
      };

      reader.readAsDataURL(file);
    } catch (error) {
      const apiError = mapError(error);
      dispatch(addNotification({
        type: 'error',
        title: 'Processing Error',
        message: apiError.message,
        autoHide: true,
      }));
    }
  }, [dispatch]);

  const detectAnalysisType = (file: File, dataUrl: string): 'sketch' | 'photo' | 'technical_drawing' | 'auto' => {
    // Simple heuristics based on filename and potentially image characteristics
    const filename = file.name.toLowerCase();

    if (filename.includes('sketch') || filename.includes('drawing') || filename.includes('draft')) {
      return 'sketch';
    }

    if (filename.includes('technical') || filename.includes('blueprint') || filename.includes('cad')) {
      return 'technical_drawing';
    }

    if (filename.includes('photo') || file.type === 'image/jpeg') {
      return 'photo';
    }

    return 'auto';
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    handleFileSelect(e.dataTransfer.files);
  }, [handleFileSelect]);

  const handleFileInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    handleFileSelect(e.target.files);
  }, [handleFileSelect]);

  const handleAnalyze = useCallback(() => {
    if (!imagePreview) return;

    const base64Data = imagePreview.split(',')[1];
    onImageAnalyze(base64Data, analysisType);
    dispatch(setImageUploadOpen(false));
  }, [imagePreview, analysisType, onImageAnalyze, dispatch]);

  const handleClose = useCallback(() => {
    dispatch(setImageUploadOpen(false));
    dispatch(setImagePreview(null));
    dispatch(setUploadProgress(0));
    setUserPrompt('');
    setAnalysisType('auto');
  }, [dispatch]);

  const openFileDialog = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  if (!isImageUploadOpen) return null;

  return (
    <div className="image-upload-overlay">
      <div className="image-upload-modal">
        <div className="image-upload-header">
          <h2>Upload Image for AI Analysis</h2>
          <button className="close-button" onClick={handleClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="image-upload-content">
          {!imagePreview ? (
            <div
              className={`upload-dropzone ${isDragOver ? 'drag-over' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={openFileDialog}
            >
              <div className="upload-icon">📁</div>
              <h3>Drop your image here or click to browse</h3>
              <p>Support for sketches, photos, and technical drawings</p>
              <p className="upload-specs">
                Supported formats: JPEG, PNG, WebP<br />
                Maximum size: {maxFileSize}MB
              </p>
              {uploadProgress > 0 && uploadProgress < 100 && (
                <div className="upload-progress">
                  <div className="progress-bar">
                    <div
                      className="progress-fill"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <span>{uploadProgress.toFixed(0)}%</span>
                </div>
              )}
            </div>
          ) : (
            <div className="image-preview-section">
              <div className="image-preview">
                <img src={imagePreview} alt="Uploaded image" />
              </div>

              <div className="analysis-options">
                <div className="analysis-type-selection">
                  <label>Analysis Type:</label>
                  <select
                    value={analysisType}
                    onChange={(e) => setAnalysisType(e.target.value as any)}
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="sketch">Hand-drawn sketch</option>
                    <option value="photo">Photograph</option>
                    <option value="technical_drawing">Technical drawing/CAD</option>
                  </select>
                </div>

                <div className="user-prompt-section">
                  <label htmlFor="user-prompt">Additional Instructions (optional):</label>
                  <textarea
                    id="user-prompt"
                    value={userPrompt}
                    onChange={(e) => setUserPrompt(e.target.value)}
                    placeholder="e.g., 'Focus on the wooden joints' or 'This is a jewelry box'"
                    rows={3}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="image-upload-actions">
          {imagePreview ? (
            <>
              <button
                className="secondary-button"
                onClick={() => {
                  dispatch(setImagePreview(null));
                  dispatch(setUploadProgress(0));
                }}
              >
                Upload Different Image
              </button>
              <button
                className="primary-button"
                onClick={handleAnalyze}
              >
                Analyze Image
              </button>
            </>
          ) : (
            <button className="secondary-button" onClick={handleClose}>
              Cancel
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={acceptedFormats.join(',')}
          onChange={handleFileInputChange}
          style={{ display: 'none' }}
        />
      </div>
    </div>
  );
};

export default ImageUpload;