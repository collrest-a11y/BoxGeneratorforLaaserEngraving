import { useEffect, useCallback, useRef } from 'react';
import { KeyboardNavigation, screenReader } from '@/utils/accessibility';

interface ShortcutHandler {
  handler: (event: KeyboardEvent) => void;
  description: string;
  preventDefault?: boolean;
  enabled?: boolean;
  global?: boolean; // If true, works even when input is focused
}

interface UseKeyboardShortcutsOptions {
  enabled?: boolean;
  element?: HTMLElement | Document;
}

/**
 * Hook for managing keyboard shortcuts with accessibility features
 */
export function useKeyboardShortcuts(
  shortcuts: Record<string, ShortcutHandler>,
  options: UseKeyboardShortcutsOptions = {}
) {
  const { enabled = true, element = document } = options;
  const shortcutsRef = useRef(shortcuts);
  const enabledRef = useRef(enabled);

  // Update refs when props change
  useEffect(() => {
    shortcutsRef.current = shortcuts;
    enabledRef.current = enabled;
  }, [shortcuts, enabled]);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (!enabledRef.current) return;

    const keyString = KeyboardNavigation.getKeyString(event);
    const shortcut = shortcutsRef.current[keyString];

    if (!shortcut) return;

    // Check if shortcut is enabled
    if (shortcut.enabled === false) return;

    // Check if we should ignore when input is focused
    const activeElement = document.activeElement;
    const isInputFocused = activeElement instanceof HTMLElement && (
      activeElement.tagName === 'INPUT' ||
      activeElement.tagName === 'TEXTAREA' ||
      activeElement.contentEditable === 'true'
    );

    if (isInputFocused && !shortcut.global) return;

    // Prevent default if requested
    if (shortcut.preventDefault !== false) {
      event.preventDefault();
    }

    // Execute handler
    try {
      shortcut.handler(event);
    } catch (error) {
      console.error('Error executing keyboard shortcut:', error);
      screenReader.announceError('Keyboard shortcut failed to execute');
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const targetElement = element as any;
    targetElement.addEventListener('keydown', handleKeyDown);

    return () => {
      targetElement.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled, element, handleKeyDown]);

  // Return helper functions
  return {
    getShortcutsList: useCallback(() => {
      return Object.entries(shortcuts)
        .filter(([_, shortcut]) => shortcut.enabled !== false)
        .map(([key, shortcut]) => ({
          key: key.replace(/Key|Digit/g, '').replace(/\+/g, ' + '),
          description: shortcut.description,
        }));
    }, [shortcuts]),

    announceShortcuts: useCallback(() => {
      const shortcutsList = Object.entries(shortcuts)
        .filter(([_, shortcut]) => shortcut.enabled !== false)
        .map(([key, shortcut]) => {
          const formattedKey = key.replace(/Key|Digit/g, '').replace(/\+/g, ' plus ');
          return `${formattedKey}: ${shortcut.description}`;
        })
        .join(', ');

      screenReader.announce(`Available keyboard shortcuts: ${shortcutsList}`);
    }, [shortcuts]),
  };
}

/**
 * Common keyboard shortcuts for the application
 */
export const createCommonShortcuts = (handlers: {
  onSave?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onNew?: () => void;
  onOpen?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onFind?: () => void;
  onHelp?: () => void;
}) => {
  const shortcuts: Record<string, ShortcutHandler> = {};

  if (handlers.onSave) {
    shortcuts['Control+KeyS'] = {
      handler: handlers.onSave,
      description: 'Save current project',
      global: true,
    };
  }

  if (handlers.onUndo) {
    shortcuts['Control+KeyZ'] = {
      handler: handlers.onUndo,
      description: 'Undo last action',
      global: true,
    };
  }

  if (handlers.onRedo) {
    shortcuts['Control+KeyY'] = {
      handler: handlers.onRedo,
      description: 'Redo last undone action',
      global: true,
    };
    // Alternative shortcut
    shortcuts['Control+Shift+KeyZ'] = {
      handler: handlers.onRedo,
      description: 'Redo last undone action',
      global: true,
    };
  }

  if (handlers.onNew) {
    shortcuts['Control+KeyN'] = {
      handler: handlers.onNew,
      description: 'Create new project',
      global: true,
    };
  }

  if (handlers.onOpen) {
    shortcuts['Control+KeyO'] = {
      handler: handlers.onOpen,
      description: 'Open project',
      global: true,
    };
  }

  if (handlers.onCopy) {
    shortcuts['Control+KeyC'] = {
      handler: handlers.onCopy,
      description: 'Copy selection',
      global: false, // Allow default behavior in inputs
    };
  }

  if (handlers.onPaste) {
    shortcuts['Control+KeyV'] = {
      handler: handlers.onPaste,
      description: 'Paste from clipboard',
      global: false, // Allow default behavior in inputs
    };
  }

  if (handlers.onFind) {
    shortcuts['Control+KeyF'] = {
      handler: handlers.onFind,
      description: 'Find in templates',
      global: true,
    };
  }

  if (handlers.onHelp) {
    shortcuts['F1'] = {
      handler: handlers.onHelp,
      description: 'Show help',
      global: true,
    };
  }

  return shortcuts;
};

/**
 * Navigation shortcuts for panel switching
 */
export const createNavigationShortcuts = (handlers: {
  onSwitchToPanel?: (panel: string) => void;
  onToggleSidebar?: () => void;
  onNextPanel?: () => void;
  onPrevPanel?: () => void;
}) => {
  const shortcuts: Record<string, ShortcutHandler> = {};

  if (handlers.onSwitchToPanel) {
    shortcuts['Control+Digit1'] = {
      handler: () => handlers.onSwitchToPanel!('parameters'),
      description: 'Switch to Parameters panel',
      global: true,
    };

    shortcuts['Control+Digit2'] = {
      handler: () => handlers.onSwitchToPanel!('templates'),
      description: 'Switch to Templates panel',
      global: true,
    };

    shortcuts['Control+Digit3'] = {
      handler: () => handlers.onSwitchToPanel!('editor'),
      description: 'Switch to Visual Editor panel',
      global: true,
    };

    shortcuts['Control+Digit4'] = {
      handler: () => handlers.onSwitchToPanel!('projects'),
      description: 'Switch to Projects panel',
      global: true,
    };

    shortcuts['Control+Digit5'] = {
      handler: () => handlers.onSwitchToPanel!('history'),
      description: 'Switch to History panel',
      global: true,
    };
  }

  if (handlers.onToggleSidebar) {
    shortcuts['Control+KeyB'] = {
      handler: handlers.onToggleSidebar,
      description: 'Toggle sidebar',
      global: true,
    };
  }

  if (handlers.onNextPanel) {
    shortcuts['Control+Tab'] = {
      handler: handlers.onNextPanel,
      description: 'Next panel',
      global: true,
    };
  }

  if (handlers.onPrevPanel) {
    shortcuts['Control+Shift+Tab'] = {
      handler: handlers.onPrevPanel,
      description: 'Previous panel',
      global: true,
    };
  }

  return shortcuts;
};

/**
 * Editor-specific shortcuts
 */
export const createEditorShortcuts = (handlers: {
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  onSelectAll?: () => void;
  onDeleteSelected?: () => void;
  onEscape?: () => void;
}) => {
  const shortcuts: Record<string, ShortcutHandler> = {};

  if (handlers.onZoomIn) {
    shortcuts['Control+Equal'] = {
      handler: handlers.onZoomIn,
      description: 'Zoom in',
      global: true,
    };
  }

  if (handlers.onZoomOut) {
    shortcuts['Control+Minus'] = {
      handler: handlers.onZoomOut,
      description: 'Zoom out',
      global: true,
    };
  }

  if (handlers.onZoomReset) {
    shortcuts['Control+Digit0'] = {
      handler: handlers.onZoomReset,
      description: 'Reset zoom',
      global: true,
    };
  }

  if (handlers.onSelectAll) {
    shortcuts['Control+KeyA'] = {
      handler: handlers.onSelectAll,
      description: 'Select all',
      global: false,
    };
  }

  if (handlers.onDeleteSelected) {
    shortcuts['Delete'] = {
      handler: handlers.onDeleteSelected,
      description: 'Delete selected items',
      global: false,
    };
    shortcuts['Backspace'] = {
      handler: handlers.onDeleteSelected,
      description: 'Delete selected items',
      global: false,
    };
  }

  if (handlers.onEscape) {
    shortcuts['Escape'] = {
      handler: handlers.onEscape,
      description: 'Cancel current action',
      global: true,
    };
  }

  return shortcuts;
};