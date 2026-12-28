import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus, UserRole } from '@prisma/client';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { LodgingNotFoundException } from '../exceptions/lodging-not-found.exception';
import { LodgingRepository } from '../repositories/lodging.repository';
import { LodgingService } from './lodging.service';

describe('LodgingService', () => {
  let service: LodgingService;
  let lodgingRepository: Record<string, jest.Mock>;
  let storageService: { uploadFile: jest.Mock; deleteFileByUrl: jest.Mock };

  const baseEntity = {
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
    createdBy: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    addressUrl: null,
    website: null,
  };

  beforeEach(async () => {
    lodgingRepository = {
      getAllAmenities: jest.fn().mockResolvedValue([{ id: 1, name: 'Wifi' }]),
      findAll: jest.fn().mockResolvedValue([baseEntity]),
      findById: jest.fn(),
      create: jest.fn().mockResolvedValue(baseEntity),
      update: jest.fn().mockResolvedValue(baseEntity),
      updateStatus: jest.fn().mockResolvedValue(baseEntity),
      delete: jest.fn(),
      addImage: jest.fn().mockResolvedValue({ id: 3, imageUrl: 'https://cdn/l.jpg' }),
      findImageById: jest.fn(),
      deleteImage: jest.fn(),
    };
    storageService = {
      uploadFile: jest.fn().mockResolvedValue('https://cdn/l.jpg'),
      deleteFileByUrl: jest.fn().mockResolvedValue(true),
    };
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LodgingService,
        { provide: LodgingRepository, useValue: lodgingRepository },
        { provide: SupabaseStorageService, useValue: storageService },
      ],
    }).compile();

    service = module.get(LodgingService);
  });

  it('getLodgingById ném LodgingNotFoundException khi không tồn tại', async () => {
    lodgingRepository.findById.mockResolvedValueOnce(null);
    await expect(service.getLodgingById(99)).rejects.toThrow(LodgingNotFoundException);
  });

  it('CRUD lodging và upload/delete image hoạt động đúng', async () => {
    await expect(service.getAllAmenities()).resolves.toEqual([{ id: 1, name: 'Wifi' }]);
    lodgingRepository.findAll.mockResolvedValueOnce([]);
    const created = await service.createLodging({ name: 'Hotel A' } as any);
    expect(created.name).toBe('Hotel A');

    lodgingRepository.findById.mockResolvedValue(baseEntity);
    await expect(service.deleteLodging(1)).resolves.toEqual({
      message: 'Đã xóa nơi lưu trú ID 1 thành công.',
    });

    lodgingRepository.findById.mockResolvedValue({ ...baseEntity, status: 'APPROVED' });
    await expect(service.uploadImages(1, [{ originalname: 'l.jpg' } as any], 1, UserRole.USER)).rejects.toThrow(
      ForbiddenException,
    );

    lodgingRepository.findById.mockResolvedValue({ ...baseEntity, status: 'PENDING', createdBy: 1 });
    await expect(service.uploadImages(1, [{ originalname: 'l.jpg' } as any], 2, UserRole.USER)).rejects.toThrow(
      ForbiddenException,
    );
    const imgs = await service.uploadImages(1, [{ originalname: 'l.jpg' } as any], 1, UserRole.USER);
    expect(imgs).toEqual([{ id: 3, imageUrl: 'https://cdn/l.jpg' }]);

    await service.createLodging({ name: 'Hotel B', status: 'APPROVED' } as any, 5, UserRole.USER);
    expect(lodgingRepository.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'PENDING' }),
      5,
    );

    lodgingRepository.findImageById.mockResolvedValueOnce(null);
    await expect(service.deleteImage(8)).rejects.toThrow(NotFoundException);
  });
});
