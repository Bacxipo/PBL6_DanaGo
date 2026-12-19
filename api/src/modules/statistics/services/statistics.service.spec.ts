import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus } from '@prisma/client';
import { StatisticsRepository } from '../repositories/statistics.repository';
import { StatisticsService } from './statistics.service';

describe('StatisticsService', () => {
  let service: StatisticsService;
  let statisticsRepository: Record<string, jest.Mock>;

  beforeEach(async () => {
    statisticsRepository = {
      findItinerariesSince: jest.fn(),
      countNewUsersSince: jest.fn().mockResolvedValue(5),
      countReviewsSince: jest.fn().mockResolvedValue(3),
      countItineraryItemsByDestination: jest.fn(),
      countFavoritesByDestination: jest.fn(),
      countReviewsByDestination: jest.fn(),
      findDestinations: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatisticsService,
        { provide: StatisticsRepository, useValue: statisticsRepository },
      ],
    }).compile();

    service = module.get(StatisticsService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('tính toán đúng avgTripDays, avgBudget, buckets, categories, districts và topDestinations', async () => {
    const fixedNow = Date.UTC(2026, 4, 15, 5, 0, 0);
    jest.spyOn(Date, 'now').mockReturnValue(fixedNow);

    statisticsRepository.findItinerariesSince.mockResolvedValue([
      {
        createdAt: new Date(fixedNow - 86_400_000),
        startDate: new Date('2026-05-10'),
        endDate: new Date('2026-05-12'),
        budget: 3000000,
      },
      {
        createdAt: new Date(fixedNow - 86_400_000),
        startDate: new Date('2026-05-14'),
        endDate: new Date('2026-05-14'),
        budget: 0,
      },
    ]);
    statisticsRepository.countItineraryItemsByDestination.mockResolvedValue([
      { destinationId: 1, _count: { _all: 4 } },
    ]);
    statisticsRepository.countFavoritesByDestination.mockResolvedValue([
      { destinationId: 1, _count: { _all: 2 } },
    ]);
    statisticsRepository.countReviewsByDestination.mockResolvedValue([
      { destinationId: 1, _count: { _all: 1 } },
    ]);
    statisticsRepository.findDestinations.mockResolvedValue([
      {
        id: 1,
        name: 'Mỹ Khê',
        district: 'Sơn Trà',
        status: ContentStatus.APPROVED,
        avgRating: 4.8,
        category: { id: 1, name: 'Biển', iconUrl: null },
      },
    ]);

    const res = await service.getTrends(14);

    expect(res.days).toBe(14);
    expect(res.itineraries).toBe(2);
    expect(res.avgTripDays).toBe(2);
    expect(res.avgBudget).toBe(3000000);
    expect(res.itineraryTrend).toHaveLength(2);
    expect(res.itineraryTrend.reduce((s, b) => s + b.count, 0)).toBe(2);
    expect(res.categories[0]).toEqual({ id: 1, name: 'Biển', iconUrl: undefined, count: 4 });
    expect(res.districts[0]).toEqual({ name: 'Sơn Trà', count: 4 });
    expect(res.topDestinations[0].id).toBe(1);
  });

  it('giới hạn days trong khoảng [1, 730] và xử lý khi không có dữ liệu', async () => {
    statisticsRepository.findItinerariesSince.mockResolvedValue([]);
    statisticsRepository.countItineraryItemsByDestination.mockResolvedValue([]);
    statisticsRepository.countFavoritesByDestination.mockResolvedValue([]);
    statisticsRepository.countReviewsByDestination.mockResolvedValue([]);
    statisticsRepository.findDestinations.mockResolvedValue([]);

    const res = await service.getTrends(9999);
    expect(res.days).toBe(730);
    expect(res.avgTripDays).toBe(0);
    expect(res.avgBudget).toBe(0);
    expect(res.topDestinations).toEqual([]);
  });
});
