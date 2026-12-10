import type { NotificationItem } from '../types/operations';
import { apiRequest } from './apiClient';

export const notificationService = {
  list() {
    return apiRequest<{ notifications: NotificationItem[] }>('/notifications');
  },

  markRead(id: string) {
    return apiRequest<{ notification: NotificationItem }>(
      `/notifications/${encodeURIComponent(id)}/read`,
      {
        method: 'PATCH',
      }
    );
  },
};
