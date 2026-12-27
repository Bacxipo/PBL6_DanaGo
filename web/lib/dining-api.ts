import { apiRequest } from './api-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export interface DiningImage {
  id: number;
  imageUrl: string;
}

export interface DiningItem {
  id: number;
  name: string;
  type: 'quan_an' | 'nha_hang' | 'ca_phe' | string;
  address: string;
  district: string;
  region?: string;
  latitude: number;
  longitude: number;
  dishes?: string;
  priceMin?: number;
  priceMax?: number;
  priceUnit: string;
  openTime: string;
  closeTime: string;
  avgRating: number;
  description?: string;
  addressUrl?: string;
  status: string;
  images?: DiningImage[];
}

export interface GetDiningsFilter {
  status?: string;
  search?: string;
  type?: string;
  district?: string;
  region?: string;
  maxPrice?: number;
}

export async function getDinings(filters: GetDiningsFilter = {}): Promise<DiningItem[]> {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.type && filters.type !== 'ALL') params.set('type', filters.type);
  if (filters.district && filters.district !== 'ALL') params.set('district', filters.district);
  if (filters.region && filters.region !== 'ALL') params.set('region', filters.region);
  if (filters.maxPrice && filters.maxPrice > 0) params.set('maxPrice', String(filters.maxPrice));

  const qs = params.toString();
  const res = await fetch(`${API_BASE_URL}/dinings${qs ? `?${qs}` : ''}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Không thể tải danh sách ẩm thực (${res.status})`);
  }
  return res.json();
}

export interface CreateDiningProposalInput {
  name: string;
  type: 'quan_an' | 'nha_hang' | 'ca_phe';
  district: string;
  address?: string;
  dishes?: string;
  priceMin?: number;
  priceMax?: number;
  openTime?: string;
  closeTime?: string;
  description?: string;
  addressUrl?: string;
}

export async function createDiningProposal(
  input: CreateDiningProposalInput,
  files: File[],
  token: string,
): Promise<DiningItem> {
  const created = await apiRequest<DiningItem>('/dinings', {
    method: 'POST',
    body: input,
    token,
  });

  if (files.length > 0) {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    await apiRequest(`/dinings/${created.id}/images`, {
      method: 'POST',
      body: formData,
      token,
    });
  }

  return created;
}
