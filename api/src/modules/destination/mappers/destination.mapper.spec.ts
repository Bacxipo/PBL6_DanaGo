import { ContentStatus } from '@prisma/client';
import { DestinationMapper } from './destination.mapper';

describe('DestinationMapper', () => {
  it('chuyển đổi Decimal latitude/longitude/avgRating sang number và map images', () => {
    const dto = DestinationMapper.toResponseDto({
      id: 1,
      name: 'Bà Nà Hills',
      description: 'Đẹp',
      district: 'Hòa Vang',
      latitude: '15.9977' as any,
      longitude: '107.9881' as any,
      addressUrl: 'https://maps.google.com',
      categoryId: 2,
      categoryName: 'Giải trí',
      ticketPrice: '900k',
      openHours: '07:00-22:00',
      avgRating: '4.8' as any,
      isFeatured: true,
      status: ContentStatus.APPROVED,
      createdBy: 1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      images: [{ id: 10, imageUrl: 'https://img/bn.jpg' }] as any,
      distance: 12.5,
    } as any);

    expect(dto.latitude).toBe(15.9977);
    expect(dto.longitude).toBe(107.9881);
    expect(dto.avgRating).toBe(4.8);
    expect(dto.images).toEqual([{ id: 10, imageUrl: 'https://img/bn.jpg' }]);
    expect(dto.distance).toBe(12.5);
  });

  it('trả về undefined cho trường null và avgRating = 0 khi null', () => {
    const dto = DestinationMapper.toResponseDto({
      id: 2,
      name: 'Cầu Rồng',
      description: null,
      district: 'Hải Châu',
      latitude: null,
      longitude: null,
      addressUrl: null,
      categoryId: null,
      ticketPrice: null,
      openHours: null,
      avgRating: null,
      isFeatured: false,
      status: ContentStatus.PENDING,
      createdBy: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    } as any);

    expect(dto.latitude).toBeUndefined();
    expect(dto.longitude).toBeUndefined();
    expect(dto.avgRating).toBe(0);
    expect(dto.images).toBeUndefined();
  });
});
