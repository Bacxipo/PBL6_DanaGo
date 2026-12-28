import { ContentStatus } from '@prisma/client';
import { ReviewMapper } from './review.mapper';

describe('ReviewMapper', () => {
  it('map đầy đủ review kèm user và images', () => {
    const dto = ReviewMapper.toResponseDto({
      id: 10,
      userId: 2,
      destinationId: 5,
      rating: 5,
      comment: 'Tuyet voi',
      status: ContentStatus.APPROVED,
      createdAt: new Date('2026-02-01T10:00:00.000Z'),
      user: { fullName: 'Minh', avatarUrl: 'https://img/a.png' },
      images: [{ id: 1, imageUrl: 'https://img/1.png' }],
      destination: {
        id: 5,
        name: 'Bà Nà Hills',
        district: 'Hòa Vang',
        images: [{ imageUrl: 'https://img/dest.png' }],
      },
    });

    expect(dto).toEqual({
      id: 10,
      userId: 2,
      destinationId: 5,
      rating: 5,
      comment: 'Tuyet voi',
      status: ContentStatus.APPROVED,
      createdAt: '2026-02-01T10:00:00.000Z',
      user: { fullName: 'Minh', avatarUrl: 'https://img/a.png' },
      images: [{ id: 1, imageUrl: 'https://img/1.png' }],
      destination: {
        id: 5,
        name: 'Bà Nà Hills',
        district: 'Hòa Vang',
        imageUrl: 'https://img/dest.png',
      },
    });
  });

  it('xử lý an toàn khi user/images undefined và createdAt là string', () => {
    const dto = ReviewMapper.toResponseDto({
      id: 11,
      userId: 3,
      destinationId: 6,
      rating: 4,
      comment: null,
      status: ContentStatus.PENDING,
      createdAt: '2026-02-01T10:00:00.000Z',
    });

    expect(dto.createdAt).toBe('2026-02-01T10:00:00.000Z');
    expect(dto.user).toBeUndefined();
    expect(dto.images).toBeUndefined();
  });
});
