import { ContentStatus } from '@prisma/client';
import { LodgingMapper } from './lodging.mapper';

describe('LodgingMapper', () => {
  it('map lodging và mặc định mảng rỗng cho images, amenities, amenityIds', () => {
    const dto = LodgingMapper.toResponseDto({
      id: 1,
      name: 'Hotel A',
      type: 'Hotel',
      district: 'Hải Châu',
      region: null,
      latitude: null,
      longitude: null,
      pricePerNight: 500000,
      pricePpNight: 250000,
      maxGuests: 2,
      checkin: '14:00',
      checkout: '12:00',
      avgRating: 4.5,
      description: null,
      status: ContentStatus.APPROVED,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      addressUrl: null,
      website: null,
    } as any);

    expect(dto.images).toEqual([]);
    expect(dto.amenities).toEqual([]);
    expect(dto.amenityIds).toEqual([]);
  });

  it('giữ nguyên images, amenities và amenityIds khi có dữ liệu', () => {
    const dto = LodgingMapper.toResponseDto({
      id: 2,
      name: 'Resort B',
      type: 'Resort',
      district: 'Ngũ Hành Sơn',
      region: null,
      latitude: null,
      longitude: null,
      pricePerNight: null,
      pricePpNight: null,
      maxGuests: null,
      checkin: null,
      checkout: null,
      avgRating: 5,
      description: null,
      status: ContentStatus.PENDING,
      createdBy: 7,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      addressUrl: null,
      website: null,
      images: [{ id: 1, imageUrl: 'https://img/l.jpg' }],
      amenities: [{ id: 2, name: 'Wifi' } as any],
      amenityIds: [2],
    } as any);

    expect(dto.images).toEqual([{ id: 1, imageUrl: 'https://img/l.jpg' }]);
    expect(dto.amenityIds).toEqual([2]);
    expect(dto.amenities).toHaveLength(1);
  });
});
