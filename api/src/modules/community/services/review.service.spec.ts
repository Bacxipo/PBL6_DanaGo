import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus } from '@prisma/client';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { DestinationService } from '../../destination/services/destination.service';
import { ReviewRepository } from '../repositories/review.repository';
import { ReviewService } from './review.service';

describe('ReviewService', () => {
  let service: ReviewService;
  let reviewRepository: Record<string, jest.Mock>;
  let destinationService: { findRatingTarget: jest.Mock; updateAvgRating: jest.Mock };
  let storageService: { uploadFile: jest.Mock };

  const baseReview = {
    id: 1,
    userId: 10,
    destinationId: 5,
    rating: 4,
    comment: 'Tot',
    status: ContentStatus.PENDING,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    reviewRepository = {
      findByDestinationId: jest.fn(),
      findByUserId: jest.fn(),
      findByUserAndDestination: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findPendingReviews: jest.fn(),
      findApprovedReviews: jest.fn(),
      updateStatus: jest.fn(),
      calculateAvgRating: jest.fn().mockResolvedValue({ sumRating: 4, totalReviews: 1 }),
    };
    destinationService = {
      findRatingTarget: jest.fn().mockResolvedValue({ id: 5, avgRating: 0 }),
      updateAvgRating: jest.fn(),
    };
    storageService = { uploadFile: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewService,
        { provide: ReviewRepository, useValue: reviewRepository },
        { provide: DestinationService, useValue: destinationService },
        { provide: SupabaseStorageService, useValue: storageService },
      ],
    }).compile();

    service = module.get(ReviewService);
  });

  it('createReview ném NotFoundException nếu điểm đến không tồn tại, ConflictException nếu đã đánh giá', async () => {
    destinationService.findRatingTarget.mockResolvedValueOnce(null);
    await expect(service.createReview(10, { destinationId: 99, rating: 5 })).rejects.toThrow(NotFoundException);

    reviewRepository.findByUserAndDestination.mockResolvedValueOnce(baseReview);
    await expect(service.createReview(10, { destinationId: 5, rating: 5 })).rejects.toThrow(ConflictException);
  });

  it('createReview upload ảnh, tạo review và cập nhật avgRating', async () => {
    reviewRepository.findByUserAndDestination.mockResolvedValue(null);
    storageService.uploadFile.mockResolvedValue('https://cdn/r1.jpg');
    reviewRepository.create.mockResolvedValue(baseReview);

    const res = await service.createReview(
      10,
      { destinationId: 5, rating: 4, comment: 'Tot' },
      [{ originalname: 'r1.jpg' } as any],
    );

    expect(storageService.uploadFile).toHaveBeenCalledWith(expect.anything(), 'review_image', 'dest-5');
    expect(destinationService.updateAvgRating).toHaveBeenCalledWith(5, 4);
    expect(res.id).toBe(1);
  });

  it('updateReview và deleteReview kiểm tra quyền sở hữu / admin', async () => {
    reviewRepository.findById.mockResolvedValue(baseReview);

    await expect(service.updateReview(1, 999, { rating: 3 })).rejects.toThrow(ForbiddenException);
    await expect(service.deleteReview(1, 999, false)).rejects.toThrow(ForbiddenException);

    await expect(service.deleteReview(1, 999, true)).resolves.toEqual({ message: 'Xóa đánh giá thành công.' });
    expect(reviewRepository.delete).toHaveBeenCalledWith(1);
  });

  it('moderateReview cập nhật status và tính lại avgRating (reset về 0 nếu không còn review)', async () => {
    reviewRepository.findById.mockResolvedValue(baseReview);
    reviewRepository.updateStatus.mockResolvedValue({ ...baseReview, status: ContentStatus.APPROVED });

    const res = await service.moderateReview(1, ContentStatus.APPROVED);
    expect(res.status).toBe(ContentStatus.APPROVED);
    expect(destinationService.updateAvgRating).toHaveBeenCalledWith(5, 4);

    reviewRepository.calculateAvgRating.mockResolvedValueOnce({ sumRating: 0, totalReviews: 0 });
    await service.deleteReview(1, 10, false);
    expect(destinationService.updateAvgRating).toHaveBeenLastCalledWith(5, 0);
  });
});
