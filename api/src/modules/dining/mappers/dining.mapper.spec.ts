import { ContentStatus } from '@prisma/client';
import { DiningMapper } from './dining.mapper';

describe('DiningMapper', () => {
  it('map đầy đủ dining và mặc định images = [] khi undefined', () => {
    const dto = DiningMapper.toResponseDto({
      id: 1,
      name: 'Mì Quảng Bà Mua',
      type: 'Quán ăn',
      address: '19 Trần Bình Trọng',
      district: 'Hải Châu',
      region: 'Trung tâm',
      latitude: 16.06,
      longitude: 108.22,
      dishes: 'Mì Quảng',
      priceMin: 35000,
      priceMax: 60000,
      priceUnit: 'VND',
      openTime: '06:30',
      closeTime: '21:30',
      avgRating: 4.5,
      description: null,
      addressUrl: null,
      status: ContentStatus.APPROVED,
      createdBy: 1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    } as any);

    expect(dto.id).toBe(1);
    expect(dto.images).toEqual([]);
  });

  it('map danh sách images khi có', () => {
    const dto = DiningMapper.toResponseDto({
      id: 2,
      name: 'Quán B',
      type: 'Nhà hàng',
      address: '123',
      district: 'Sơn Trà',
      region: null,
      latitude: null,
      longitude: null,
      dishes: null,
      priceMin: null,
      priceMax: null,
      priceUnit: null,
      openTime: null,
      closeTime: null,
      avgRating: 0,
      description: null,
      addressUrl: null,
      status: ContentStatus.PENDING,
      createdBy: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      images: [{ id: 5, imageUrl: 'https://img/d.jpg' }] as any,
    } as any);

    expect(dto.images).toEqual([{ id: 5, imageUrl: 'https://img/d.jpg' }]);
  });
});
