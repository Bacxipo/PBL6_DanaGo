import { NotificationMapper } from './notification.mapper';

describe('NotificationMapper', () => {
  it('map notification và chuyển các trường null sang undefined', () => {
    const dto = NotificationMapper.toResponseDto({
      id: 7,
      userId: 1,
      type: 'SYSTEM',
      title: null,
      content: 'Chào mừng',
      referenceType: null,
      referenceId: null,
      isRead: false,
      createdAt: new Date('2026-04-01T12:00:00.000Z'),
    });

    expect(dto).toEqual({
      id: 7,
      type: 'SYSTEM',
      title: undefined,
      content: 'Chào mừng',
      referenceType: undefined,
      referenceId: undefined,
      isRead: false,
      createdAt: '2026-04-01T12:00:00.000Z',
    });
  });
});
