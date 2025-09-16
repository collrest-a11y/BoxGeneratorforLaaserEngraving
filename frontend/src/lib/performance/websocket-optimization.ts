/**
 * WebSocket connection optimization utilities
 * Provides optimized real-time communication for parameter updates and progress tracking
 */

import React from 'react';

/**
 * WebSocket connection states
 */
export type WebSocketState =
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'reconnecting'
  | 'error';

/**
 * Message types for the WebSocket protocol
 */
export interface WebSocketMessage {
  id: string;
  type: string;
  timestamp: number;
  data: any;
  priority?: 'low' | 'normal' | 'high';
}

/**
 * WebSocket optimization options
 */
export interface WebSocketOptions {
  url: string;
  protocols?: string[];
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
  heartbeatInterval?: number;
  messageQueueSize?: number;
  binaryType?: 'blob' | 'arraybuffer';
  enableCompression?: boolean;
  enableBatching?: boolean;
  batchInterval?: number;
}

/**
 * Connection statistics
 */
export interface ConnectionStats {
  connectedAt?: number;
  disconnectedAt?: number;
  reconnectAttempts: number;
  messagesSent: number;
  messagesReceived: number;
  bytesTransferred: number;
  avgLatency: number;
  lastPingTime?: number;
}

/**
 * Optimized WebSocket wrapper with automatic reconnection and batching
 */
export class OptimizedWebSocket {
  private ws: WebSocket | null = null;
  private state: WebSocketState = 'disconnected';
  private options: Required<WebSocketOptions>;
  private messageQueue: WebSocketMessage[] = [];
  private batchQueue: WebSocketMessage[] = [];
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private batchTimer: NodeJS.Timeout | null = null;
  private stats: ConnectionStats = {
    reconnectAttempts: 0,
    messagesSent: 0,
    messagesReceived: 0,
    bytesTransferred: 0,
    avgLatency: 0,
  };

  constructor(options: WebSocketOptions) {
    this.options = {
      protocols: [],
      reconnectInterval: 3000,
      maxReconnectAttempts: 10,
      heartbeatInterval: 30000,
      messageQueueSize: 100,
      binaryType: 'arraybuffer',
      enableCompression: true,
      enableBatching: false,
      batchInterval: 100,
      ...options,
    };
  }

  /**
   * Connect to the WebSocket server
   */
  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    this.state = 'connecting';
    this.notifyStateChange();

    try {
      this.ws = new WebSocket(this.options.url, this.options.protocols);
      this.ws.binaryType = this.options.binaryType;

      this.setupEventHandlers();
    } catch (error) {
      console.error('WebSocket connection failed:', error);
      this.handleError(error as Error);
    }
  }

  /**
   * Disconnect from the WebSocket server
   */
  disconnect(): void {
    this.clearTimers();

    if (this.ws) {
      this.ws.close(1000, 'User initiated disconnect');
      this.ws = null;
    }

    this.state = 'disconnected';
    this.stats.disconnectedAt = Date.now();
    this.notifyStateChange();
  }

  /**
   * Send a message with automatic queuing and batching
   */
  send(type: string, data: any, priority: 'low' | 'normal' | 'high' = 'normal'): void {
    const message: WebSocketMessage = {
      id: generateId(),
      type,
      data,
      timestamp: Date.now(),
      priority,
    };

    if (this.state === 'connected' && this.ws?.readyState === WebSocket.OPEN) {
      if (this.options.enableBatching && priority !== 'high') {
        this.addToBatch(message);
      } else {
        this.sendMessage(message);
      }
    } else {
      // Queue message for later sending
      this.queueMessage(message);
    }
  }

  /**
   * Subscribe to messages of a specific type
   */
  on(type: string, callback: (data: any) => void): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(callback);

    // Return unsubscribe function
    return () => {
      const typeListeners = this.listeners.get(type);
      if (typeListeners) {
        typeListeners.delete(callback);
        if (typeListeners.size === 0) {
          this.listeners.delete(type);
        }
      }
    };
  }

  /**
   * Get current connection state
   */
  getState(): WebSocketState {
    return this.state;
  }

  /**
   * Get connection statistics
   */
  getStats(): ConnectionStats {
    return { ...this.stats };
  }

  /**
   * Measure connection latency
   */
  async ping(): Promise<number> {
    return new Promise((resolve, reject) => {
      if (this.state !== 'connected') {
        reject(new Error('Not connected'));
        return;
      }

      const startTime = Date.now();
      const pingId = generateId();

      const unsubscribe = this.on('pong', (data) => {
        if (data.pingId === pingId) {
          const latency = Date.now() - startTime;
          this.updateLatencyStats(latency);
          unsubscribe();
          resolve(latency);
        }
      });

      this.send('ping', { pingId }, 'high');

      // Timeout after 5 seconds
      setTimeout(() => {
        unsubscribe();
        reject(new Error('Ping timeout'));
      }, 5000);
    });
  }

  private setupEventHandlers(): void {
    if (!this.ws) return;

    this.ws.onopen = () => {
      this.state = 'connected';
      this.stats.connectedAt = Date.now();
      this.stats.reconnectAttempts = 0;
      this.notifyStateChange();
      this.startHeartbeat();
      this.flushMessageQueue();
    };

    this.ws.onmessage = (event) => {
      this.stats.messagesReceived++;
      this.stats.bytesTransferred += event.data.length || event.data.byteLength || 0;

      try {
        let message: WebSocketMessage;

        if (typeof event.data === 'string') {
          message = JSON.parse(event.data);
        } else {
          // Handle binary data if needed
          message = this.parseBinaryMessage(event.data);
        }

        this.handleMessage(message);
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    this.ws.onclose = (event) => {
      this.state = 'disconnected';
      this.stats.disconnectedAt = Date.now();
      this.clearTimers();
      this.notifyStateChange();

      if (!event.wasClean && this.stats.reconnectAttempts < this.options.maxReconnectAttempts) {
        this.scheduleReconnect();
      }
    };

    this.ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      this.handleError(new Error('WebSocket connection error'));
    };
  }

  private sendMessage(message: WebSocketMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    try {
      const serialized = JSON.stringify(message);
      this.ws.send(serialized);
      this.stats.messagesSent++;
      this.stats.bytesTransferred += serialized.length;
    } catch (error) {
      console.error('Error sending WebSocket message:', error);
      this.queueMessage(message);
    }
  }

  private addToBatch(message: WebSocketMessage): void {
    this.batchQueue.push(message);

    if (!this.batchTimer) {
      this.batchTimer = setTimeout(() => {
        this.flushBatch();
      }, this.options.batchInterval);
    }
  }

  private flushBatch(): void {
    if (this.batchQueue.length === 0) return;

    const batchMessage: WebSocketMessage = {
      id: generateId(),
      type: 'batch',
      timestamp: Date.now(),
      data: { messages: this.batchQueue },
    };

    this.sendMessage(batchMessage);
    this.batchQueue = [];

    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }

  private queueMessage(message: WebSocketMessage): void {
    if (this.messageQueue.length >= this.options.messageQueueSize) {
      // Remove oldest low priority message
      const oldestIndex = this.messageQueue.findIndex(m => m.priority !== 'high');
      if (oldestIndex !== -1) {
        this.messageQueue.splice(oldestIndex, 1);
      } else {
        this.messageQueue.shift(); // Remove oldest if all are high priority
      }
    }

    // Insert message based on priority
    const insertIndex = this.messageQueue.findIndex(m =>
      getPriorityValue(message.priority!) > getPriorityValue(m.priority!)
    );

    if (insertIndex === -1) {
      this.messageQueue.push(message);
    } else {
      this.messageQueue.splice(insertIndex, 0, message);
    }
  }

  private flushMessageQueue(): void {
    while (this.messageQueue.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
      const message = this.messageQueue.shift()!;
      this.sendMessage(message);
    }
  }

  private handleMessage(message: WebSocketMessage): void {
    // Handle special message types
    if (message.type === 'ping') {
      this.send('pong', message.data, 'high');
      return;
    }

    if (message.type === 'batch') {
      // Handle batch messages
      for (const batchedMessage of message.data.messages) {
        this.handleMessage(batchedMessage);
      }
      return;
    }

    // Notify listeners
    const typeListeners = this.listeners.get(message.type);
    if (typeListeners) {
      typeListeners.forEach(callback => {
        try {
          callback(message.data);
        } catch (error) {
          console.error('Error in message handler:', error);
        }
      });
    }

    // Notify wildcard listeners
    const wildcardListeners = this.listeners.get('*');
    if (wildcardListeners) {
      wildcardListeners.forEach(callback => {
        try {
          callback(message);
        } catch (error) {
          console.error('Error in wildcard handler:', error);
        }
      });
    }
  }

  private scheduleReconnect(): void {
    this.state = 'reconnecting';
    this.notifyStateChange();

    this.reconnectTimer = setTimeout(() => {
      this.stats.reconnectAttempts++;
      this.connect();
    }, this.options.reconnectInterval * Math.pow(2, Math.min(this.stats.reconnectAttempts, 5)));
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      if (this.state === 'connected') {
        this.ping().catch(() => {
          // Ping failed, connection might be dead
          this.disconnect();
          this.scheduleReconnect();
        });
      }
    }, this.options.heartbeatInterval);
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }

  private handleError(error: Error): void {
    this.state = 'error';
    this.notifyStateChange();
    console.error('WebSocket error:', error);
  }

  private notifyStateChange(): void {
    const stateListeners = this.listeners.get('stateChange');
    if (stateListeners) {
      stateListeners.forEach(callback => {
        try {
          callback({ state: this.state, stats: this.stats });
        } catch (error) {
          console.error('Error in state change handler:', error);
        }
      });
    }
  }

  private updateLatencyStats(latency: number): void {
    this.stats.lastPingTime = latency;
    this.stats.avgLatency = (this.stats.avgLatency * 0.9) + (latency * 0.1);
  }

  private parseBinaryMessage(data: ArrayBuffer): WebSocketMessage {
    // Implement binary message parsing if needed
    // For now, return a placeholder
    return {
      id: generateId(),
      type: 'binary',
      timestamp: Date.now(),
      data: new Uint8Array(data),
    };
  }
}

/**
 * React hook for WebSocket connections
 */
export function useWebSocket(url: string, options: Partial<WebSocketOptions> = {}) {
  const wsRef = React.useRef<OptimizedWebSocket | null>(null);
  const [state, setState] = React.useState<WebSocketState>('disconnected');
  const [stats, setStats] = React.useState<ConnectionStats>({
    reconnectAttempts: 0,
    messagesSent: 0,
    messagesReceived: 0,
    bytesTransferred: 0,
    avgLatency: 0,
  });

  React.useEffect(() => {
    const ws = new OptimizedWebSocket({ url, ...options });
    wsRef.current = ws;

    const unsubscribe = ws.on('stateChange', ({ state, stats }) => {
      setState(state);
      setStats(stats);
    });

    ws.connect();

    return () => {
      unsubscribe();
      ws.disconnect();
    };
  }, [url]);

  const send = React.useCallback(
    (type: string, data: any, priority?: 'low' | 'normal' | 'high') => {
      wsRef.current?.send(type, data, priority);
    },
    []
  );

  const subscribe = React.useCallback(
    (type: string, callback: (data: any) => void) => {
      return wsRef.current?.on(type, callback) || (() => {});
    },
    []
  );

  return {
    state,
    stats,
    send,
    subscribe,
    ping: () => wsRef.current?.ping(),
  };
}

/**
 * Real-time parameter synchronization hook
 */
export function useRealtimeSync<T>(
  url: string,
  initialData: T,
  options: { syncInterval?: number; conflictResolution?: 'client' | 'server' | 'timestamp' } = {}
) {
  const [data, setData] = React.useState<T>(initialData);
  const [isSync, setIsSync] = React.useState(true);
  const lastUpdateRef = React.useRef<number>(Date.now());
  const { send, subscribe } = useWebSocket(url);

  // Send updates to server
  const updateData = React.useCallback((updates: Partial<T>) => {
    const timestamp = Date.now();
    lastUpdateRef.current = timestamp;

    setData(prev => {
      const newData = { ...prev, ...updates };
      send('dataUpdate', { data: newData, timestamp }, 'normal');
      return newData;
    });
  }, [send]);

  // Receive updates from server
  React.useEffect(() => {
    const unsubscribe = subscribe('dataUpdate', (payload: { data: T; timestamp: number; clientId: string }) => {
      const { data: serverData, timestamp, clientId } = payload;

      // Skip our own updates
      if (clientId === getClientId()) return;

      // Conflict resolution
      if (options.conflictResolution === 'timestamp' && timestamp < lastUpdateRef.current) {
        return; // Server data is older, keep client data
      }

      setData(serverData);
      setIsSync(true);
    });

    return unsubscribe;
  }, [subscribe, options.conflictResolution]);

  return {
    data,
    updateData,
    isSync,
  };
}

// Helper functions
function generateId(): string {
  return Math.random().toString(36).substr(2, 9);
}

function getPriorityValue(priority: 'low' | 'normal' | 'high'): number {
  switch (priority) {
    case 'high': return 3;
    case 'normal': return 2;
    case 'low': return 1;
    default: return 2;
  }
}

function getClientId(): string {
  if (typeof window !== 'undefined') {
    let clientId = localStorage.getItem('websocket-client-id');
    if (!clientId) {
      clientId = generateId();
      localStorage.setItem('websocket-client-id', clientId);
    }
    return clientId;
  }
  return 'server';
}

// Global WebSocket manager for shared connections
export class WebSocketManager {
  private connections = new Map<string, OptimizedWebSocket>();

  getConnection(url: string, options?: WebSocketOptions): OptimizedWebSocket {
    if (!this.connections.has(url)) {
      this.connections.set(url, new OptimizedWebSocket({ url, ...options }));
    }
    return this.connections.get(url)!;
  }

  closeConnection(url: string): void {
    const connection = this.connections.get(url);
    if (connection) {
      connection.disconnect();
      this.connections.delete(url);
    }
  }

  closeAllConnections(): void {
    for (const connection of this.connections.values()) {
      connection.disconnect();
    }
    this.connections.clear();
  }
}

export const wsManager = new WebSocketManager();