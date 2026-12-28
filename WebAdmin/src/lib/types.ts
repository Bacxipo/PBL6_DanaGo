// Kiểu dữ liệu khớp backend: api/prisma/schema.prisma và api/src/modules/*
// (Prisma trả null cho cột rỗng, một số DTO trả undefined)
import { todayIso } from './utils';

// ───────── Dùng chung ─────────
export type UserRole = 'ADMIN' | 'STAFF' | 'USER';
export type UserStatus = 'ACTIVE' | 'LOCKED' | 'PENDING';
export type ContentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export const CONTENT_STATUSES: ContentStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];
export const CONTENT_STATUS_LABEL: Record<ContentStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối'
};
export const DISTRICTS = ['Hải Châu', 'Sơn Trà', 'Ngũ Hành Sơn', 'Thanh Khê', 'Liên Chiểu', 'Cẩm Lệ', 'Hòa Vang', 'Hội An', 'Điện Bàn', 'Duy Xuyên', 'Tam Kỳ', 'Núi Thành'];
export const LODGING_TYPES = ['Khách sạn', 'Homestay', 'Villa', 'Nhà nghỉ', 'Resort'];

export type DiningType = 'quan_an' | 'nha_hang' | 'ca_phe';
export const DINING_TYPES: DiningType[] = ['quan_an', 'nha_hang', 'ca_phe'];
export const DINING_TYPE_LABEL: Record<string, string> = {
  quan_an: 'Quán ăn địa phương',
  nha_hang: 'Nhà hàng',
  ca_phe: 'Cà phê & Tiệm trà',
};

// ───────── dining ─────────
export interface Dining {
  id: number;
  name: string;
  type: string;
  address: string;
  district: string;
  region?: string;
  latitude: number;
  longitude: number;
  dishes?: string;
  priceMin?: number;
  priceMax?: number;
  priceUnit?: string;
  openTime: string;
  closeTime: string;
  avgRating: number;
  description?: string;
  addressUrl?: string;
  status: ContentStatus;
  createdBy?: number;
  createdAt: string;
  images?: (string | DestinationImage)[];
}

export interface DiningInput {
  name: string;
  type: string;
  address?: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  dishes?: string;
  priceMin?: number;
  priceMax?: number;
  priceUnit?: string;
  openTime?: string;
  closeTime?: string;
  avgRating?: number;
  description?: string;
  addressUrl?: string;
  status?: ContentStatus;
}

// ───────── lodging ─────────
export interface AmenityItem {
  id: number;
  code: string;
  nameVi: string;
  category: string;
}

export interface Lodging {
  id: number;
  name: string;
  type: string;
  district?: string;
  region?: string;
  latitude: number;
  longitude: number;
  pricePerNight: number;
  pricePpNight?: number;
  maxGuests: number;
  checkin: string;
  checkout: string;
  avgRating: number;
  description?: string;
  status: ContentStatus;
  createdBy?: number;
  createdAt: string;
  addressUrl?: string;
  website?: string;
  images?: (string | DestinationImage)[];
  amenities?: string[];
  amenityIds?: number[];
}

export interface LodgingInput {
  name: string;
  type: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  pricePerNight: number;
  maxGuests?: number;
  checkin?: string;
  checkout?: string;
  avgRating?: number;
  description?: string;
  addressUrl?: string;
  website?: string;
  status?: ContentStatus;
  amenityIds?: number[];
  amenities?: string[];
}

// ───────── identity ─────────
export interface User {
  id: number;
  username: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  bio?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface CreateUserInput {
  username: string;
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
}

export const ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên',
  STAFF: 'Nhân viên kiểm duyệt',
  USER: 'Du khách'
};

export const canAccessAdmin = (role?: UserRole) => role === 'ADMIN' || role === 'STAFF';

// ───────── destination ─────────
export interface DestinationImage {
  id: number;
  imageUrl: string;
}

export interface Destination {
  id: number;
  name: string;
  description?: string;
  district: string;
  latitude?: number;
  longitude?: number;
  addressUrl?: string;
  categoryId?: number;
  categoryName?: string;
  ticketPrice?: string; // VARCHAR trong DB, vd "Miễn phí", "900.000đ"
  openHours?: string;
  avgRating: number;
  status: ContentStatus;
  isFeatured?: boolean;
  createdBy?: number;
  createdAt: string;
  images?: (string | DestinationImage)[];
}

// Backend dùng forbidNonWhitelisted: gửi field ngoài DTO sẽ bị 400
export interface DestinationInput {
  name: string;
  description?: string;
  district: string;
  latitude?: number;
  longitude?: number;
  addressUrl?: string;
  categoryId?: number;
  ticketPrice?: string;
  openHours?: string;
}

// ───────── category ─────────
export interface Category {
  id: number;
  name: string;
  iconUrl?: string;
  destinationCount: number;
}
export type CategoryInput = { name: string; iconUrl?: string };

// ───────── statistics ─────────
export interface Trends {
  days: number;
  itineraries: number;
  newUsers: number;
  reviews: number;
  avgTripDays: number;
  avgBudget: number;
  itineraryTrend: { label: string; from: string; to: string; count: number }[];
  categories: { id: number; name: string; iconUrl?: string; count: number }[];
  districts: { name: string; count: number }[];
  topDestinations: { id: number; name: string; district: string; categoryName?: string; avgRating: number; inItineraries: number; favorites: number; reviews: number }[];
}

// ───────── event ─────────
export interface EventItem {
  id: number;
  name: string;
  description: string | null;
  destinationId: number | null;
  locationNote: string | null;
  startDate: string; // ISO, vd 2026-10-01T00:00:00.000Z
  endDate: string;
  ticketPrice: string | number; // Decimal -> chuỗi
  status: ContentStatus;
  createdBy: number | null;
  createdAt: string;
  images: { id: number; imageUrl: string }[];
  destination?: { id: number; name: string; district: string } | null;
}

export interface EventInput {
  name: string;
  description?: string;
  destinationId?: number;
  locationNote?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  ticketPrice?: number;
}

export type EventTimeline = 'HAPPENING' | 'UPCOMING' | 'ENDED';
export const TIMELINE_LABEL: Record<EventTimeline, string> = {
  HAPPENING: 'Đang diễn ra',
  UPCOMING: 'Sắp diễn ra',
  ENDED: 'Đã kết thúc'
};

// DB không lưu tiến độ; tính theo ngày hiện tại
export function getTimeline({ startDate, endDate }: Pick<EventItem, 'startDate' | 'endDate'>): EventTimeline {
  const today = todayIso();
  if (today < startDate.slice(0, 10)) return 'UPCOMING';
  if (today > endDate.slice(0, 10)) return 'ENDED';
  return 'HAPPENING';
}

// ───────── review (đánh giá của du khách) ─────────
export interface Review {
  id: number;
  destinationId: number;
  userId: number;
  rating: number;
  comment?: string | null;
  status: ContentStatus;
  createdBy?: number;
  createdAt: string;
  user?: { id: number; fullName: string; avatarUrl?: string };
  destination?: { id: number; name: string };
  images: (string | { id: number; imageUrl: string })[];
}

// ───────── feed (bài đăng cộng đồng) ─────────
export interface FeedPost {
  id: number;
  userId: number;
  destinationId: number | null;
  content: string;
  status: ContentStatus;
  createdBy?: number;
  createdAt: string;
  images: (string | { id: number; imageUrl: string })[];
  user: { id: number; username: string; fullName: string; avatarUrl: string | null };
  _count: { likes: number; comments: number };
}
