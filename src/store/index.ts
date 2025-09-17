import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { claudeApiService } from './api/claudeApiService';
import boxParamsReducer from './slices/boxParamsSlice';
import geometryReducer from './slices/geometrySlice';
import uiReducer from './slices/uiSlice';
import usageReducer from './slices/usageSlice';
import historyReducer from './slices/historySlice';
import projectsReducer from './slices/projectsSlice';

export const store = configureStore({
  reducer: {
    boxParams: boxParamsReducer,
    geometry: geometryReducer,
    ui: uiReducer,
    usage: usageReducer,
    history: historyReducer,
    projects: projectsReducer,
    [claudeApiService.reducerPath]: claudeApiService.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore RTK Query action types
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
        // Ignore Date fields in BoxParams, Geometry, History, and Projects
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

// Enable listener behavior for RTK Query
setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

// Export hooks for typed usage
export { useAppDispatch, useAppSelector } from './hooks';
