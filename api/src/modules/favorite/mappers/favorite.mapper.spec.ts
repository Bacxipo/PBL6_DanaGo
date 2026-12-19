import { ContentStatus } from '@prisma/client';
import { FavoriteMapper } from './favorite.mapper';

describe('FavoriteMapper', () => {
  it('map favorite kèm destination qua DestinationMapper', () => {
    const createdAt = new Date('2026-03-01T00:00:00.000Z');
    const dto = FavoriteMapper.toResponseDto({
      userId: 1,
      destinationId: 9,
      createdAt,
      destination: {
        id: 9,
        name: 'Mỹ Khê',
        description: null,
        district: 'Sơn Trà',
        latitude: '16.05' as any,
        longitude: '108.24' as any,
        addressUrl: null,
        categoryId: null,
        ticketPrice: null,
        openHours: null,
        avgRating: '4.9' as any,
        isFeatured: true,
        status: ContentStatus.APPROVED,
        createdBy: null,
        createdAt,
      } as any,
    });

    expect(dto.destinationId).toBe(9);
    expect(dto.createdAt).toBe(createdAt);
    expect(dto.destination.name).toBe('Mỹ Khê');
    expect(dto.destination.avgRating).toBe(4.9);
  });
});
