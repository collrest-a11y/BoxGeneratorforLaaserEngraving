import React, { useEffect, useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { removeNotification } from '@/store/slices/uiSlice';
import './NotificationSystem.css';

export const NotificationSystem: React.FC = () => {
  const dispatch = useAppDispatch();
  const { notifications } = useAppSelector(state => state.ui);

  const handleRemoveNotification = useCallback((id: string) => {
    dispatch(removeNotification(id));
  }, [dispatch]);

  // Auto-remove notifications that have autoHide set to true
  useEffect(() => {
    const timers: NodeJS.Timeout[] = [];

    notifications.forEach(notification => {
      if (notification.autoHide) {
        const timer = setTimeout(() => {
          handleRemoveNotification(notification.id);
        }, 5000); // Auto-hide after 5 seconds

        timers.push(timer);
      }
    });

    return () => {
      timers.forEach(timer => clearTimeout(timer));
    };
  }, [notifications, handleRemoveNotification]);

  const getNotificationIcon = (type: string): string => {
    switch (type) {
      case 'success':
        return '✅';
      case 'error':
        return '❌';
      case 'warning':
        return '⚠️';
      case 'info':
      default:
        return 'ℹ️';
    }
  };

  if (notifications.length === 0) {
    return null;
  }

  return (
    <div className="notification-system">
      {notifications.map(notification => (
        <div
          key={notification.id}
          className={`notification notification-${notification.type}`}
        >
          <div className="notification-content">
            <div className="notification-header">
              <span className="notification-icon">
                {getNotificationIcon(notification.type)}
              </span>
              <h4 className="notification-title">{notification.title}</h4>
              <button
                className="notification-close"
                onClick={() => handleRemoveNotification(notification.id)}
                aria-label="Close notification"
              >
                ×
              </button>
            </div>
            <p className="notification-message">{notification.message}</p>
            <div className="notification-timestamp">
              {notification.timestamp.toLocaleTimeString()}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default NotificationSystem;