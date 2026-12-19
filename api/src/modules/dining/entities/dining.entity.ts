export class DiningImageEntity {
  id: number;
  diningId: number;
  imageUrl: string;
}

export class DiningEntity {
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
  priceUnit: string;
  openTime: string;
  closeTime: string;
  avgRating: number;
  description?: string;
  addressUrl?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  createdBy?: number;
  createdAt: Date;
  images?: DiningImageEntity[];
}
