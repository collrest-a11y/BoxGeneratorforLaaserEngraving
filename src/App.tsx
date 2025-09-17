import React, { useState } from 'react';
import { useAppSelector } from './store/hooks';
import AIAnalysisWorkflow from './components/AIAnalysisWorkflow';
import AIRefinementInterface from './components/AIRefinementInterface';
import CostManagement from './components/CostManagement';
import NotificationSystem from './components/NotificationSystem';
import PreviewPanel from './components/preview/PreviewPanel';
import './App.css';

function App() {
  const [activeTab, setActiveTab] = useState<'analysis' | 'refinement' | 'cost' | 'preview'>('analysis');
  const { current: currentBoxParams } = useAppSelector(state => state.boxParams);
  const { isAnalyzing, isRefining } = useAppSelector(state => state.ui);
  const { current: currentGeometry, isGenerating } = useAppSelector(state => state.geometry);

  const handleTabChange = (tab: 'analysis' | 'refinement' | 'cost' | 'preview') => {
    setActiveTab(tab);
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <h1>Epic Interactive Laser Box Generator</h1>
          <p>AI-powered design generation for laser engraving</p>
        </div>

        {/* Cost Management Quick View */}
        <div className="header-sidebar">
          <CostManagement showDetailed={false} />
        </div>
      </header>

      <nav className="app-navigation">
        <div className="nav-tabs">
          <button
            className={`nav-tab ${activeTab === 'analysis' ? 'active' : ''}`}
            onClick={() => handleTabChange('analysis')}
            disabled={isAnalyzing || isRefining}
          >
            <span className="tab-icon">📷</span>
            AI Analysis
            {isAnalyzing && <span className="loading-indicator">●</span>}
          </button>

          <button
            className={`nav-tab ${activeTab === 'refinement' ? 'active' : ''}`}
            onClick={() => handleTabChange('refinement')}
            disabled={!currentBoxParams || isAnalyzing || isRefining}
          >
            <span className="tab-icon">🎯</span>
            Refinement
            {isRefining && <span className="loading-indicator">●</span>}
          </button>

          <button
            className={`nav-tab ${activeTab === 'cost' ? 'active' : ''}`}
            onClick={() => handleTabChange('cost')}
            disabled={isAnalyzing || isRefining}
          >
            <span className="tab-icon">💰</span>
            Cost Management
          </button>

          <button
            className={`nav-tab ${activeTab === 'preview' ? 'active' : ''}`}
            onClick={() => handleTabChange('preview')}
            disabled={!currentBoxParams || isAnalyzing || isRefining}
          >
            <span className="tab-icon">👁️</span>
            Preview
            {isGenerating && <span className="loading-indicator">●</span>}
          </button>
        </div>

        {currentBoxParams && (
          <div className="current-design-info">
            <span className="design-indicator">📦</span>
            <span className="design-name">{currentBoxParams.name}</span>
            <span className="design-dimensions">
              {currentBoxParams.dimensions.width} × {currentBoxParams.dimensions.height} × {currentBoxParams.dimensions.depth} {currentBoxParams.dimensions.unit}
            </span>
          </div>
        )}
      </nav>

      <main className="app-main">
        {activeTab === 'analysis' && (
          <div className="tab-content">
            <AIAnalysisWorkflow
              onAnalysisComplete={(response) => {
                console.log('Analysis completed:', response);
              }}
            />
          </div>
        )}

        {activeTab === 'refinement' && (
          <div className="tab-content">
            <AIRefinementInterface
              onRefinementComplete={(response) => {
                console.log('Refinement completed:', response);
              }}
            />
          </div>
        )}

        {activeTab === 'cost' && (
          <div className="tab-content">
            <CostManagement showDetailed={true} />
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="tab-content tab-content--preview">
            <PreviewPanel
              geometry={currentGeometry}
              isLoading={isGenerating}
              onExportSVG={() => {
                console.log('SVG export initiated');
              }}
              onFaceSelect={(faceId) => {
                console.log('Face selected:', faceId);
              }}
            />
          </div>
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-content">
          <p>
            Powered by Claude AI • Built for makers and designers •
            <a href="#" target="_blank" rel="noopener noreferrer">
              Learn More
            </a>
          </p>
        </div>
      </footer>

      {/* Global Systems */}
      <NotificationSystem />
    </div>
  );
}

export default App;
