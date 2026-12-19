import { UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus } from '@prisma/client';
import { DestinationNotFoundException } from '../../destination/exceptions/destination-not-found.exception';
import { DestinationService } from '../../destination/services/destination.service';
import { FavoriteRepository } from '../repositories/favorite.repository';
import { FavoriteService } from './favorite.service';

describe('FavoriteService', () => {
  let service: FavoriteService;
  let favoriteRepository: Record<string, jest.Mock>;
  let destinationService: { isApprovedDestination: jest.Mock };

  beforeEach(async () => {
    favoriteRepository = {
      findAllByUserId: jest.fn(),
      add: jest.fn(),
      remove: jest.fn(),
      findRecentDestinationNames: jest.fn(),
    };
    destinationService = { isApprovedDestination: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FavoriteService,
        { provide: FavoriteRepository, useValue: favoriteRepository },
        { provide: DestinationService, useValue: destinationService },
      ],
    }).compile();

    service = module.get(FavoriteService);
  });

  it('từ chối userId không hợp lệ', async () => {
    await expect(service.getUserFavorites(0)).rejects.toThrow(UnauthorizedException);
    await expect(service.addFavorite(-1, 1)).rejects.toThrow(UnauthorizedException);
  });

  it('addFavorite ném DestinationNotFoundException nếu địa điểm chưa APPROVED', async () => {
    destinationService.isApprovedDestination.mockResolvedValue(false);
    await expect(service.addFavorite(1, 99)).rejects.toThrow(DestinationNotFoundException);
    expect(favoriteRepository.add).not.toHaveBeenCalled();
  });

  it('addFavorite / removeFavorite / getUserFavorites hoạt động đúng', async () => {
    destinationService.isApprovedDestination.mockResolvedValue(true);
    await expect(service.addFavorite(1, 5)).resolves.toEqual({ isFavorited: true });
    await expect(service.removeFavorite(1, 5)).resolves.toEqual({ isFavorited: false });

    favoriteRepository.findAllByUserId.mockResolvedValue([
      {
        destinationId: 5,
        createdAt: new Date('2026-01-01'),
        destination: {
          id: 5,
          name: 'Mỹ Khê',
          district: 'Sơn Trà',
          isFeatured: true,
          status: ContentStatus.APPROVED,
          createdAt: new Date('2026-01-01'),
        },
      },
    ]);
    const list = await service.getUserFavorites(1);
    expect(list).toHaveLength(1);
    expect(list[0].destination.name).toBe('Mỹ Khê');
  });
});
