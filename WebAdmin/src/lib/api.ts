import { CONTENT_STATUSES, type AmenityItem, type AuthResponse, type Category, type CategoryInput, type ContentStatus, type CreateUserInput, type Destination, type DestinationImage, type DestinationInput, type Dining, type DiningInput, type EventInput, type EventItem, type FeedPost, type Lodging, type LodgingInput, type Review, type Trends, type User, type UserStatus } from './types';

// Luôn gọi backend thật; đặt NEXT_PUBLIC_API_URL khi cần trỏ sang host khác (mặc định localhost:5000).
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

// ───────── Phiên đăng nhập (token + thông tin user) ─────────
// localStorage có thể bị chặn (chế độ riêng tư...) nên bọc try/catch.
const TOKEN_KEY = 'danago_admin_token';
const USER_KEY = 'danago_admin_user';

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const tokenStorage = {
  get: () => read(TOKEN_KEY),
  getUser: (): User | null => {
    try {
      return JSON.parse(read(USER_KEY) ?? 'null');
    } catch {
      return null;
    }
  },
  set: (token: string, user: User) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch { }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch { }
  }
};

// ───────── HTTP client ─────────

// Thông báo khi route chưa tồn tại ở backend; các trang dùng isMissingApi để vẫn hiện giao diện
export const MISSING_API_PREFIX = 'Backend chưa có API này';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// Gọi khi token hết hạn / không hợp lệ (AuthProvider đăng ký để đẩy về trang đăng nhập)
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: (() => void) | null) => {
  onUnauthorized = handler;
};

type Query = Record<string, string | number | undefined>;

// NestJS trả lỗi dạng { message: string | string[] }
async function readError(res: Response) {
  try {
    const { message } = await res.json();
    if (message) return Array.isArray(message) ? message.join('\n') : String(message);
  } catch { }
  return `Lỗi ${res.status}: ${res.statusText || 'không xác định'}`;
}

async function request<T>(method: string, path: string, body?: unknown, query?: Query): Promise<T> {
  const url = new URL(path, API_BASE_URL);
  Object.entries(query ?? {}).forEach(([k, v]) => v !== undefined && url.searchParams.set(k, String(v)));

  const token = tokenStorage.get();
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        ...(!isFormData && body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` })
      },
      body: isFormData ? (body as FormData) : (body !== undefined ? JSON.stringify(body) : undefined)
    });
  } catch {
    throw new ApiError(0, `Không kết nối được máy chủ API (${API_BASE_URL}). Kiểm tra backend đã chạy chưa.`);
  }

  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    const message = await readError(res);
    // NestJS trả "Cannot GET /đường-dẫn" khi route chưa tồn tại
    throw new ApiError(res.status, res.status === 404 && message.startsWith('Cannot ') ? `${MISSING_API_PREFIX} (${method} ${path}).` : message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, undefined, query),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path)
};

// ───────── Nội dung có trạng thái duyệt (điểm đến, sự kiện, bài đăng) ─────────
// Backend mặc định chỉ trả APPROVED nên muốn lấy hết phải gọi từng trạng thái.
const listAll = async <T extends { id: number }>(path: string) =>
  (await Promise.all(CONTENT_STATUSES.map((status) => api.get<T[]>(path, { status })))).flat().sort((a, b) => b.id - a.id);

const setStatus = <T>(path: string, id: number, status: ContentStatus) => api.patch<T>(`${path}/${id}/status`, { status });

// Backend luôn tạo ở trạng thái PENDING; nội dung do admin/staff tạo thì duyệt luôn
const createApproved = async <T extends { id: number }>(path: string, body: unknown) => setStatus<T>(path, (await api.post<T>(path, body)).id, 'APPROVED');

// ───────── Endpoint theo module backend ─────────
export const authApi = {
  // Cổng quản trị: BE chỉ nhận ADMIN/STAFF ở endpoint này
  login: (emailOrUsername: string, password: string) => api.post<AuthResponse>('/identity/auth/admin/login', { emailOrUsername, password })
};

// Chỉ ADMIN gọi được
export const userApi = {
  list: () => api.get<User[]>('/identity/users'),
  create: (input: CreateUserInput) => api.post<User>('/identity/users', input),
  setStatus: (id: number, status: UserStatus) => api.patch<User>(`/identity/users/${id}/status`, { status }),
  // Đổi ảnh đại diện của chính mình (mọi vai trò đều gọi được) - PATCH /identity/users/me/avatar, field "file"
  updateMyAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.patch<User>('/identity/users/me/avatar', formData);
  }
};

export const destinationApi = {
  listAll: () => listAll<Destination>('/destinations'),
  // Chỉ địa điểm người dùng đề xuất qua bài đăng (không gồm điểm đến admin tự tạo)
  listProposals: (status: ContentStatus) =>
    api.get<Destination[]>('/destinations', { status, proposals: 'true' }),
  getById: (id: number) => api.get<Destination>(`/destinations/${id}`),
  create: (input: DestinationInput) => createApproved<Destination>('/destinations', input),
  update: (id: number, input: DestinationInput) => api.put<Destination>(`/destinations/${id}`, input),
  setStatus: (id: number, status: ContentStatus) => setStatus<Destination>('/destinations', id, status),
  // Bật/tắt địa điểm nổi bật (trang chủ du khách) - chỉ địa điểm đã duyệt
  setFeatured: (id: number, isFeatured: boolean) => api.patch<Destination>(`/destinations/${id}/featured`, { isFeatured }),
  remove: (id: number) => api.delete(`/destinations/${id}`),
  // Upload danh sách file ảnh lên backend (POST /destinations/:id/images)
  uploadImages: (destinationId: number, files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    return api.post<DestinationImage[]>(`/destinations/${destinationId}/images`, formData);
  },
  // Xóa ảnh của điểm đến (DELETE /destinations/images/:imageId)
  deleteImage: (imageId: number) => api.delete<{ message: string }>(`/destinations/images/${imageId}`)
};

export const eventApi = {
  listAll: () => listAll<EventItem>('/events'),
  create: (input: EventInput) => createApproved<EventItem>('/events', input),
  update: (id: number, input: EventInput) => api.put<EventItem>(`/events/${id}`, input),
  setStatus: (id: number, status: ContentStatus) => setStatus<EventItem>('/events', id, status),
  remove: (id: number) => api.delete(`/events/${id}`),
  // Upload danh sách file ảnh lên backend (POST /events/:id/images)
  uploadImages: (eventId: number, files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    return api.post<DestinationImage[]>(`/events/${eventId}/images`, formData);
  },
  // Xóa ảnh của sự kiện (DELETE /events/images/:imageId)
  deleteImage: (imageId: number) => api.delete<{ message: string }>(`/events/images/${imageId}`)
};

export const categoryApi = {
  list: () => api.get<Category[]>('/destinations/categories'),
  create: (input: CategoryInput) =>
    api.post<Category>('/destinations/categories', input),

  update: (id: number, input: CategoryInput) =>
    api.put<Category>(`/destinations/categories/${id}`, input),

  remove: (id: number) =>
    api.delete(`/destinations/categories/${id}`)
};

export const reviewApi = {
  // Review giờ luôn APPROVED ngay khi tạo/sửa -> chỉ còn ý nghĩa xem danh sách đã duyệt
  listApproved: () => api.get<Review[]>('/community/reviews/admin/approved'),
  setStatus: (id: number, status: ContentStatus) => setStatus<Review>('/community/reviews', id, status),
  // Xóa hẳn đánh giá (ADMIN xóa được của mọi người; backend tự tính lại điểm sao trung bình của điểm đến)
  remove: (id: number) => api.delete<{ message: string }>(`/community/reviews/${id}`)
};

export const statsApi = {
  trends: (days: number) => api.get<Trends>('/statistics/trends', { days })
};

export const feedApi = {
  listByStatus: (status: ContentStatus) => api.get<FeedPost[]>('/feed/posts', { status }),
  setStatus: (id: number, status: ContentStatus) => setStatus<FeedPost>('/feed/posts', id, status),
  remove: (id: number) => api.delete<{ message: string; id: number }>(`/feed/posts/${id}`)
};

export const lodgingApi = {
  listAll: () => api.get<Lodging[]>('/lodgings', { status: 'ALL' }),
  listByStatus: (status: ContentStatus) => api.get<Lodging[]>('/lodgings', { status }),
  listProposals: (status: ContentStatus) =>
    api.get<Lodging[]>('/lodgings', { status, proposals: 'true' }),
  getById: (id: number) => api.get<Lodging>(`/lodgings/${id}`),
  getAmenities: () => api.get<AmenityItem[]>('/lodgings/amenities'),
  create: (input: LodgingInput) => api.post<Lodging>('/lodgings', input),
  update: (id: number, input: LodgingInput) => api.put<Lodging>(`/lodgings/${id}`, input),
  setStatus: (id: number, status: ContentStatus) => setStatus<Lodging>('/lodgings', id, status),
  remove: (id: number) => api.delete(`/lodgings/${id}`),
  uploadImages: (lodgingId: number, files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    return api.post<DestinationImage[]>(`/lodgings/${lodgingId}/images`, formData);
  },
  deleteImage: (imageId: number) => api.delete<{ message: string }>(`/lodgings/images/${imageId}`)
};

export const diningApi = {
  listAll: () => api.get<Dining[]>('/dinings', { status: 'ALL' }),
  listByStatus: (status: ContentStatus) => api.get<Dining[]>('/dinings', { status }),
  // Chỉ quán người dùng đề xuất (không gồm quán admin/staff tự tạo)
  listProposals: (status: ContentStatus) =>
    api.get<Dining[]>('/dinings', { status, proposals: 'true' }),
  getById: (id: number) => api.get<Dining>(`/dinings/${id}`),
  create: (input: DiningInput) => api.post<Dining>('/dinings', input),
  update: (id: number, input: DiningInput) => api.put<Dining>(`/dinings/${id}`, input),
  setStatus: (id: number, status: ContentStatus) => setStatus<Dining>('/dinings', id, status),
  remove: (id: number) => api.delete(`/dinings/${id}`),
  uploadImages: (diningId: number, files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    return api.post<DestinationImage[]>(`/dinings/${diningId}/images`, formData);
  },
  deleteImage: (imageId: number) => api.delete<{ message: string }>(`/dinings/images/${imageId}`)
};

export const notificationApi = {
  broadcast: (input: { title: string; content: string; type?: 'SYSTEM' | 'PROMOTION' | 'COMMUNITY' | 'ITINERARY_REMINDER' }) =>
    api.post<{ count: number }>('/notifications/broadcast', input)
};
