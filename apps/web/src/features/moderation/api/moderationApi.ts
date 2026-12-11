import { apiClient as api } from '@/shared/api/httpClient';
import type {
  AnnouncementView,
  MePermissionsView,
  ModerationContentType,
  RestrictUserDto,
  TempBanDto,
} from '@common/contracts';

export type ContentOperation = 'hide' | 'unhide' | 'delete' | 'restore';

export const moderationApi = {
  myPermissions: async (signal?: AbortSignal): Promise<MePermissionsView> => {
    const res = await api.get<MePermissionsView>('/me/permissions', { signal });
    return res.data;
  },
  moderateContent: async (
    type: ModerationContentType,
    id: string,
    operation: ContentOperation,
    reason: string,
  ): Promise<void> => {
    await api.post(
      `/admin/content/${encodeURIComponent(type)}/${encodeURIComponent(id)}/${operation}`,
      { reason },
    );
  },
  restrictUser: async (userId: string, dto: RestrictUserDto): Promise<void> => {
    await api.post(`/admin/users/${encodeURIComponent(userId)}/restrictions`, dto);
  },
  tempBan: async (userId: string, dto: TempBanDto): Promise<void> => {
    await api.post(`/admin/users/${encodeURIComponent(userId)}/temp-ban`, dto);
  },
  activeAnnouncements: async (signal?: AbortSignal): Promise<AnnouncementView[]> => {
    const res = await api.get<AnnouncementView[]>('/announcements/active', { signal });
    return Array.isArray(res.data) ? res.data : [];
  },
};
