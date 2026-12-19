import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DiningService } from '../../dining/services/dining.service';
import { DestinationService } from '../../destination/services/destination.service';
import { UserService } from '../../identity/services/user.service';
import { LodgingService } from '../../lodging/services/lodging.service';
import { ItineraryRepository } from '../repositories/itinerary.repository';
import { ItineraryService } from './itinerary.service';

describe('ItineraryService', () => {
  let service: ItineraryService;
  let itineraryRepository: Record<string, jest.Mock>;
  let destinationService: { existsById: jest.Mock };
  let lodgingService: { existsById: jest.Mock };
  let diningService: { existsById: jest.Mock };
  let userService: { findFirstUserId: jest.Mock };

  beforeEach(async () => {
    itineraryRepository = {
      findByUserId: jest.fn(),
      findById: jest.fn(),
      getAllChecklists: jest.fn(),
      findChecklistsByItinerary: jest.fn(),
      findChecklistsByItem: jest.fn(),
      createChecklistItem: jest.fn(),
      updateChecklistItem: jest.fn(),
      deleteChecklistItem: jest.fn(),
      findItemOwnerId: jest.fn(),
      findChecklistOwnerId: jest.fn(),
      deleteItinerary: jest.fn(),
      saveFullItinerary: jest.fn(),
    };
    destinationService = { existsById: jest.fn().mockResolvedValue(true) };
    lodgingService = { existsById: jest.fn().mockResolvedValue(true) };
    diningService = { existsById: jest.fn().mockResolvedValue(true) };
    userService = { findFirstUserId: jest.fn().mockResolvedValue(1) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ItineraryService,
        { provide: ItineraryRepository, useValue: itineraryRepository },
        { provide: DestinationService, useValue: destinationService },
        { provide: LodgingService, useValue: lodgingService },
        { provide: DiningService, useValue: diningService },
        { provide: UserService, useValue: userService },
      ],
    }).compile();

    service = module.get(ItineraryService);
  });

  it('chặn user xem/xóa lịch trình của người khác nhưng cho phép ADMIN', async () => {
    await expect(service.getUserItineraries(2, { sub: 1, role: 'USER' })).rejects.toThrow(ForbiddenException);

    itineraryRepository.findById.mockResolvedValueOnce(null);
    await expect(service.getItineraryById(99, { sub: 1, role: 'USER' })).rejects.toThrow(NotFoundException);

    itineraryRepository.findById.mockResolvedValue({ id: 5, userId: 2 });
    await expect(service.getItineraryById(5, { sub: 1, role: 'USER' })).rejects.toThrow(ForbiddenException);
    await expect(service.getItineraryById(5, { sub: 1, role: 'ADMIN' })).resolves.toEqual({ id: 5, userId: 2 });
  });

  it('getAllChecklists lọc theo userId với USER và không lọc với STAFF/ADMIN', async () => {
    await service.getAllChecklists({ sub: 10, role: 'USER' });
    expect(itineraryRepository.getAllChecklists).toHaveBeenCalledWith(10);

    await service.getAllChecklists({ sub: 10, role: 'STAFF' });
    expect(itineraryRepository.getAllChecklists).toHaveBeenCalledWith(undefined);
  });

  it('createChecklistItem và updateChecklistItem kiểm tra quyền sở hữu', async () => {
    itineraryRepository.findItemOwnerId.mockResolvedValueOnce(null);
    await expect(service.createChecklistItem(1, { itemName: 'Áo mưa' }, { sub: 1 })).rejects.toThrow(NotFoundException);

    itineraryRepository.findItemOwnerId.mockResolvedValueOnce(2);
    await expect(service.createChecklistItem(1, { itemName: 'Áo mưa' }, { sub: 1 })).rejects.toThrow(ForbiddenException);

    itineraryRepository.findChecklistOwnerId.mockResolvedValueOnce(1);
    await service.updateChecklistItem(7, { isChecked: true }, { sub: 1 });
    expect(itineraryRepository.updateChecklistItem).toHaveBeenCalledWith(7, { isChecked: true });
  });

  it('saveFullItinerary phân giải lodgingId/diningId/destinationId trong days và bỏ qua id tạm quá lớn', async () => {
    itineraryRepository.saveFullItinerary.mockResolvedValue({ id: 12 });

    await service.saveFullItinerary(
      {
        id: 9999999999999,
        title: 'Trip',
        startDate: '2026-06-01',
        endDate: '2026-06-02',
        days: {
          '1': [
            { tag: 'checkin', lodgingId: 3 },
            { tag: 'lunch', diningId: 4 },
            { tag: 'attraction', destinationId: 5 },
          ],
        },
      } as any,
      7,
    );

    expect(itineraryRepository.saveFullItinerary).toHaveBeenCalledWith(
      expect.objectContaining({
        id: undefined,
        userId: 7,
        days: {
          '1': [
            expect.objectContaining({ _resolvedLodgingId: 3, _resolvedDiningId: null, _resolvedDestId: null }),
            expect.objectContaining({ _resolvedLodgingId: null, _resolvedDiningId: 4, _resolvedDestId: null }),
            expect.objectContaining({ _resolvedLodgingId: null, _resolvedDiningId: null, _resolvedDestId: 5 }),
          ],
        },
      }),
    );
  });

  it('getRecentBudgets lọc bỏ ngân sách nhỏ hơn 300000', async () => {
    itineraryRepository.findByUserId.mockResolvedValue([
      { budget: 100000 },
      { budget: 2000000 },
      { budget: 5000000 },
    ]);
    await expect(service.getRecentBudgets(1, 3)).resolves.toEqual([2000000, 5000000]);
  });
});
