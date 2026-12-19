import { ItineraryMapper } from './itinerary.mapper';

describe('ItineraryMapper', () => {
  it('format startDate/endDate thành YYYY-MM-DD và chuyển budget sang number', () => {
    const dto = ItineraryMapper.toResponseDto({
      id: 3,
      userId: 1,
      title: 'Đà Nẵng 3N2Đ',
      startDate: new Date('2026-05-01T00:00:00.000Z'),
      endDate: new Date('2026-05-03T00:00:00.000Z'),
      budget: '3500000' as any,
      createdAt: new Date('2026-05-01T00:00:00.000Z'),
    });

    expect(dto).toEqual({
      id: 3,
      userId: 1,
      title: 'Đà Nẵng 3N2Đ',
      startDate: '2026-05-01',
      endDate: '2026-05-03',
      budget: 3500000,
    });
  });
});
