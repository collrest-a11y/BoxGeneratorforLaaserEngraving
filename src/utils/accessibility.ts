/**
 * Accessibility utilities for the box generator application
 */

// Focus management utilities
export class FocusManager {
  private static instance: FocusManager;
  private focusStack: HTMLElement[] = [];
  private previousFocus: HTMLElement | null = null;

  static getInstance(): FocusManager {
    if (!FocusManager.instance) {
      FocusManager.instance = new FocusManager();
    }
    return FocusManager.instance;
  }

  /**
   * Save current focus and set focus to a new element
   */
  pushFocus(element: HTMLElement): void {
    if (document.activeElement instanceof HTMLElement) {
      this.previousFocus = document.activeElement;
    }
    this.focusStack.push(element);
    element.focus();
  }

  /**
   * Restore focus to the previous element
   */
  popFocus(): void {
    this.focusStack.pop();
    if (this.previousFocus) {
      this.previousFocus.focus();
      this.previousFocus = null;
    }
  }

  /**
   * Trap focus within a container element
   */
  trapFocus(container: HTMLElement): () => void {
    const focusableElements = this.getFocusableElements(container);
    if (focusableElements.length === 0) return () => {};

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;

      if (event.shiftKey) {
        // Shift + Tab: move backwards
        if (document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab: move forwards
        if (document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    };

    container.addEventListener('keydown', handleKeyDown);

    // Focus first element initially
    firstElement.focus();

    // Return cleanup function
    return () => {
      container.removeEventListener('keydown', handleKeyDown);
    };
  }

  /**
   * Get all focusable elements within a container
   */
  getFocusableElements(container: HTMLElement): HTMLElement[] {
    const focusableSelectors = [
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[href]',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable="true"]',
    ].join(', ');

    return Array.from(container.querySelectorAll(focusableSelectors)).filter(
      (element) => {
        return (
          element instanceof HTMLElement &&
          this.isVisible(element) &&
          !element.hasAttribute('disabled')
        );
      }
    ) as HTMLElement[];
  }

  /**
   * Check if element is visible
   */
  private isVisible(element: HTMLElement): boolean {
    const style = window.getComputedStyle(element);
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      element.offsetWidth > 0 &&
      element.offsetHeight > 0
    );
  }
}

// Announcement utilities for screen readers
export class ScreenReaderAnnouncer {
  private static instance: ScreenReaderAnnouncer;
  private liveRegion: HTMLElement;

  static getInstance(): ScreenReaderAnnouncer {
    if (!ScreenReaderAnnouncer.instance) {
      ScreenReaderAnnouncer.instance = new ScreenReaderAnnouncer();
    }
    return ScreenReaderAnnouncer.instance;
  }

  constructor() {
    this.liveRegion = this.createLiveRegion();
  }

  /**
   * Create an invisible live region for screen reader announcements
   */
  private createLiveRegion(): HTMLElement {
    const liveRegion = document.createElement('div');
    liveRegion.setAttribute('aria-live', 'polite');
    liveRegion.setAttribute('aria-atomic', 'true');
    liveRegion.style.cssText = `
      position: absolute;
      left: -10000px;
      width: 1px;
      height: 1px;
      overflow: hidden;
    `;
    document.body.appendChild(liveRegion);
    return liveRegion;
  }

  /**
   * Announce a message to screen readers
   */
  announce(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
    this.liveRegion.setAttribute('aria-live', priority);
    this.liveRegion.textContent = message;

    // Clear after a brief delay to allow for repeated announcements
    setTimeout(() => {
      this.liveRegion.textContent = '';
    }, 1000);
  }

  /**
   * Announce status changes
   */
  announceStatus(status: string): void {
    this.announce(`Status: ${status}`, 'polite');
  }

  /**
   * Announce errors
   */
  announceError(error: string): void {
    this.announce(`Error: ${error}`, 'assertive');
  }

  /**
   * Announce successful actions
   */
  announceSuccess(message: string): void {
    this.announce(`Success: ${message}`, 'polite');
  }
}

// Keyboard navigation utilities
export class KeyboardNavigation {
  /**
   * Standard keyboard shortcuts for common actions
   */
  static readonly SHORTCUTS = {
    SAVE: 'Control+KeyS',
    UNDO: 'Control+KeyZ',
    REDO: 'Control+KeyY',
    COPY: 'Control+KeyC',
    PASTE: 'Control+KeyV',
    FIND: 'Control+KeyF',
    NEW: 'Control+KeyN',
    OPEN: 'Control+KeyO',
    PRINT: 'Control+KeyP',
    HELP: 'F1',
    ESCAPE: 'Escape',
    ENTER: 'Enter',
    SPACE: 'Space',
    ARROW_UP: 'ArrowUp',
    ARROW_DOWN: 'ArrowDown',
    ARROW_LEFT: 'ArrowLeft',
    ARROW_RIGHT: 'ArrowRight',
    TAB: 'Tab',
    HOME: 'Home',
    END: 'End',
    PAGE_UP: 'PageUp',
    PAGE_DOWN: 'PageDown',
  };

  /**
   * Create a keyboard event listener with proper key handling
   */
  static createKeyHandler(
    handlers: Record<string, (event: KeyboardEvent) => void>
  ): (event: KeyboardEvent) => void {
    return (event: KeyboardEvent) => {
      const key = this.getKeyString(event);
      const handler = handlers[key];

      if (handler) {
        event.preventDefault();
        handler(event);
      }
    };
  }

  /**
   * Get standardized key string for event
   */
  static getKeyString(event: KeyboardEvent): string {
    const parts: string[] = [];

    if (event.ctrlKey) parts.push('Control');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    if (event.metaKey) parts.push('Meta');

    parts.push(event.code);

    return parts.join('+');
  }

  /**
   * Navigate through a list of elements with arrow keys
   */
  static createArrowKeyNavigation(
    container: HTMLElement,
    options: {
      selector?: string;
      orientation?: 'horizontal' | 'vertical' | 'both';
      wrap?: boolean;
      onActivate?: (element: HTMLElement) => void;
    } = {}
  ): () => void {
    const {
      selector = '[role="option"], button, [tabindex="0"]',
      orientation = 'vertical',
      wrap = true,
      onActivate,
    } = options;

    const handleKeyDown = (event: KeyboardEvent) => {
      const elements = Array.from(container.querySelectorAll(selector)) as HTMLElement[];
      const currentIndex = elements.indexOf(event.target as HTMLElement);

      if (currentIndex === -1) return;

      let nextIndex = currentIndex;

      switch (event.key) {
        case 'ArrowUp':
          if (orientation === 'vertical' || orientation === 'both') {
            event.preventDefault();
            nextIndex = currentIndex - 1;
            if (nextIndex < 0 && wrap) nextIndex = elements.length - 1;
          }
          break;

        case 'ArrowDown':
          if (orientation === 'vertical' || orientation === 'both') {
            event.preventDefault();
            nextIndex = currentIndex + 1;
            if (nextIndex >= elements.length && wrap) nextIndex = 0;
          }
          break;

        case 'ArrowLeft':
          if (orientation === 'horizontal' || orientation === 'both') {
            event.preventDefault();
            nextIndex = currentIndex - 1;
            if (nextIndex < 0 && wrap) nextIndex = elements.length - 1;
          }
          break;

        case 'ArrowRight':
          if (orientation === 'horizontal' || orientation === 'both') {
            event.preventDefault();
            nextIndex = currentIndex + 1;
            if (nextIndex >= elements.length && wrap) nextIndex = 0;
          }
          break;

        case 'Home':
          event.preventDefault();
          nextIndex = 0;
          break;

        case 'End':
          event.preventDefault();
          nextIndex = elements.length - 1;
          break;

        case 'Enter':
        case ' ':
          event.preventDefault();
          if (onActivate) {
            onActivate(elements[currentIndex]);
          } else {
            elements[currentIndex].click();
          }
          return;
      }

      if (nextIndex !== currentIndex && nextIndex >= 0 && nextIndex < elements.length) {
        elements[nextIndex].focus();
      }
    };

    container.addEventListener('keydown', handleKeyDown);

    return () => {
      container.removeEventListener('keydown', handleKeyDown);
    };
  }
}

// Color contrast utilities
export class ColorContrast {
  /**
   * Calculate color contrast ratio between two colors
   */
  static getContrastRatio(color1: string, color2: string): number {
    const rgb1 = this.hexToRgb(color1);
    const rgb2 = this.hexToRgb(color2);

    if (!rgb1 || !rgb2) return 0;

    const l1 = this.getLuminance(rgb1);
    const l2 = this.getLuminance(rgb2);

    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);

    return (lighter + 0.05) / (darker + 0.05);
  }

  /**
   * Check if color combination meets WCAG contrast requirements
   */
  static meetsContrastRequirement(
    color1: string,
    color2: string,
    level: 'AA' | 'AAA' = 'AA',
    size: 'normal' | 'large' = 'normal'
  ): boolean {
    const ratio = this.getContrastRatio(color1, color2);

    const requirements = {
      AA: { normal: 4.5, large: 3 },
      AAA: { normal: 7, large: 4.5 },
    };

    return ratio >= requirements[level][size];
  }

  /**
   * Convert hex color to RGB
   */
  private static hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? {
          r: parseInt(result[1], 16),
          g: parseInt(result[2], 16),
          b: parseInt(result[3], 16),
        }
      : null;
  }

  /**
   * Calculate relative luminance of RGB color
   */
  private static getLuminance(rgb: { r: number; g: number; b: number }): number {
    const { r, g, b } = rgb;

    const [rs, gs, bs] = [r, g, b].map((c) => {
      const sRGB = c / 255;
      return sRGB <= 0.03928 ? sRGB / 12.92 : Math.pow((sRGB + 0.055) / 1.055, 2.4);
    });

    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  }
}

// Reduced motion utilities
export class MotionPreferences {
  /**
   * Check if user prefers reduced motion
   */
  static prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /**
   * Get safe animation duration based on user preferences
   */
  static getSafeAnimationDuration(defaultDuration: number): number {
    return this.prefersReducedMotion() ? 0 : defaultDuration;
  }

  /**
   * Apply animation with respect to motion preferences
   */
  static applyAnimation(
    element: HTMLElement,
    animation: Keyframe[] | PropertyIndexedKeyframes,
    options: KeyframeAnimationOptions
  ): Animation | null {
    if (this.prefersReducedMotion()) {
      // Apply only the final state
      const finalFrame = Array.isArray(animation) ? animation[animation.length - 1] : animation;
      Object.assign(element.style, finalFrame);
      return null;
    }

    return element.animate(animation, options);
  }
}

// ARIA utilities
export class AriaUtils {
  /**
   * Generate unique ID for ARIA relationships
   */
  static generateId(prefix: string = 'aria'): string {
    return `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Set up ARIA relationship between elements
   */
  static linkElements(
    sourceElement: HTMLElement,
    targetElement: HTMLElement,
    relationship: string,
    targetId?: string
  ): string {
    const id = targetId || this.generateId();
    targetElement.id = id;
    sourceElement.setAttribute(relationship, id);
    return id;
  }

  /**
   * Update ARIA live region content
   */
  static updateLiveRegion(element: HTMLElement, content: string): void {
    element.textContent = content;
  }

  /**
   * Set ARIA expanded state
   */
  static setExpanded(element: HTMLElement, expanded: boolean): void {
    element.setAttribute('aria-expanded', expanded.toString());
  }

  /**
   * Set ARIA selected state
   */
  static setSelected(element: HTMLElement, selected: boolean): void {
    element.setAttribute('aria-selected', selected.toString());
  }

  /**
   * Set ARIA pressed state for toggle buttons
   */
  static setPressed(element: HTMLElement, pressed: boolean | null): void {
    if (pressed === null) {
      element.removeAttribute('aria-pressed');
    } else {
      element.setAttribute('aria-pressed', pressed.toString());
    }
  }

  /**
   * Set ARIA disabled state
   */
  static setDisabled(element: HTMLElement, disabled: boolean): void {
    if (disabled) {
      element.setAttribute('aria-disabled', 'true');
    } else {
      element.removeAttribute('aria-disabled');
    }
  }
}

// Export singleton instances
export const focusManager = FocusManager.getInstance();
export const screenReader = ScreenReaderAnnouncer.getInstance();