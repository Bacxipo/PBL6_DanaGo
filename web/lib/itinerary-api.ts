import { fetchApi } from './api-client';

export interface ChecklistItemData {
  id?: number | string;
  itineraryItemId?: number;
  itemName: string;
  isChecked: boolean;
  activityId?: number | string;
  activityName?: string;
  dayIndex?: number;
}

export function getCurrentUserId(): number | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem('accessToken');
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length >= 2) {
      const payload = JSON.parse(atob(parts[1]));
      return payload.sub ? Number(payload.sub) : null;
    }
  } catch (e) {
    console.warn('Không thể giải mã access token:', e);
  }
  return null;
}

// Khóa localStorage lưu lịch trình theo từng tài khoản (chưa đăng nhập -> 'guest')
// để các tài khoản dùng chung một trình duyệt không thấy lịch trình của nhau.
export function getItinerariesStorageKey(): string {
  const userId = getCurrentUserId();
  return `danago_itineraries:${userId ?? 'guest'}`;
}

export async function saveItineraryFull(itineraryData: any) {
  const candidate = Number(itineraryData.id);

  const databaseId =
    Number.isInteger(candidate) &&
      candidate > 0 &&
      candidate <= 2147483647
      ? candidate
      : undefined;

  return fetchApi<{ id: number }>('/itineraries/save-full', {
    method: 'POST',
    body: JSON.stringify({
      ...itineraryData,
      id: databaseId,
    }),
  });
}

export async function fetchItinerariesByUser(userId: number | string) {
  try {
    return await fetchApi<any[]>(`/itineraries/user/${userId}`);
  } catch (err) {
    console.warn(`Lấy danh sách lịch trình của user #${userId} thất bại:`, err);
    return [];
  }
}

export async function deleteItineraryApi(id: number | string) {
  try {
    return await fetchApi(`/itineraries/${id}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.warn(`Xóa lịch trình #${id} thất bại:`, err);
    return null;
  }
}

export async function fetchItineraryById(id: number | string) {
  try {
    return await fetchApi(`/itineraries/${id}`);
  } catch (err) {
    console.warn(`Lấy dữ liệu lịch trình #${id} thất bại:`, err);
    return null;
  }
}

export async function fetchChecklistsByItinerary(itineraryId: number | string) {
  try {
    return await fetchApi<ChecklistItemData[]>(`/itineraries/${itineraryId}/checklists`);
  } catch (err) {
    console.warn(`Lấy checklist cho lịch trình #${itineraryId} thất bại:`, err);
    return [];
  }
}

export async function createChecklistItemApi(itemId: number, itemName: string, isChecked = false) {
  try {
    return await fetchApi(`/itineraries/items/${itemId}/checklists`, {
      method: 'POST',
      body: JSON.stringify({ itemName, isChecked }),
    });
  } catch (err) {
    console.warn('Tạo checklist item trên backend thất bại:', err);
    return null;
  }
}

export async function updateChecklistItemApi(id: number, data: { isChecked?: boolean; itemName?: string }) {
  try {
    return await fetchApi(`/itineraries/checklists/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  } catch (err) {
    console.warn(`Cập nhật checklist item #${id} thất bại:`, err);
    return null;
  }
}

export async function deleteChecklistItemApi(id: number) {
  try {
    return await fetchApi(`/itineraries/checklists/${id}`, {
      method: 'DELETE',
    });
  } catch (err) {
    console.warn(`Xóa checklist item #${id} thất bại:`, err);
    return null;
  }
}

export type ItineraryStatusKey = 'ongoing' | 'upcoming' | 'completed';

export interface ItineraryStatusMeta {
  key: ItineraryStatusKey;
  label: string;
  badgeClass: string;
  pillClass: string;
}

function parseDateOnly(value?: string): Date | null {
  if (!value) return null;
  const raw = String(value).trim().split('T')[0];
  if (raw.includes('/')) {
    const [d, m, y] = raw.split('/').map(Number);
    if (y && m && d) return new Date(y, m - 1, d);
  }
  const [y, m, d] = raw.split('-').map(Number);
  if (y && m && d) return new Date(y, m - 1, d);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

export function getItineraryStatus(startDate?: string, endDate?: string): ItineraryStatusMeta {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = parseDateOnly(startDate) ?? today;
  const end = parseDateOnly(endDate) ?? start;

  if (today < start) {
    return {
      key: 'upcoming',
      label: 'Sắp tới',
      badgeClass: 'bg-sky-500/90 text-white',
      pillClass: 'bg-sky-50 text-sky-700 border-sky-200',
    };
  }
  if (today > end) {
    return {
      key: 'completed',
      label: 'Đã hoàn thành',
      badgeClass: 'bg-emerald-600/90 text-white',
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  return {
    key: 'ongoing',
    label: 'Đang diễn ra',
    badgeClass: 'bg-amber-500/95 text-white',
    pillClass: 'bg-amber-50 text-amber-700 border-amber-200',
  };
}

