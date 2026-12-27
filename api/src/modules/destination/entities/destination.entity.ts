export class DestinationImageEntity {
  id: number;
  destinationId: number;
  imageUrl: string;
  uploadedBy?: number;
  createdAt: Date;
}

export class DestinationEntity {
  id: number;
  name: string;
  description?: string | null;
  district: string;
  latitude?: number;
  longitude?: number;
  addressUrl?: string;
  categoryId?: number;
  categoryName?: string;
  ticketPrice?: string;
  openHours?: string;
  avgRating: number;
  isFeatured: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdBy?: number;
  createdAt: Date;
  images?: DestinationImageEntity[];
  distance?: String;
}
