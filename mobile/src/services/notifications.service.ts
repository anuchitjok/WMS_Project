import { api } from './api';

export interface AppNotification {
  id: string;
  type?: string | null;
  title?: string | null;
  message?: string | null;
  body?: string | null;
  isRead?: boolean;
  readAt?: string | null;
  createdAt?: string;
  entityType?: string | null;
  entityId?: string | null;
}

/** GET /notifications answers a paged envelope that also carries `unread`. */
export interface NotificationPage {
  data: AppNotification[];
  total: number;
  unread: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const notificationsService = {
  async list(params: { page?: number; limit?: number; unreadOnly?: boolean } = {}) {
    const { data } = await api.get('/notifications', { params });
    return data as NotificationPage;
  },

  async markRead(id: string) {
    const { data } = await api.patch(`/notifications/${id}/read`, {});
    return data as AppNotification;
  },

  async markAllRead() {
    const { data } = await api.patch('/notifications/read-all', {});
    return data as { updated?: number };
  },
};
