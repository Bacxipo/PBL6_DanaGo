export class DiningImageDto {
  id: number;
  imageUrl: string;
}

export class DiningResponseDto {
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
  status: string;
  createdBy?: number;
  createdAt: Date;
  images?: DiningImageDto[];
}
