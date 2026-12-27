import { ConflictException } from '@nestjs/common';
import {
  assertNoDuplicatePlace,
  findDuplicatePlace,
  normalizePlaceText,
} from './duplicate.utils';

describe('duplicate.utils', () => {
  it('normalizePlaceText removes Vietnamese accents and punctuation', () => {
    expect(normalizePlaceText('Bún Chả Cá Bà Lữ!')).toBe('bun cha ca ba lu');
    expect(normalizePlaceText('Đà Nẵng - Cẩm Lệ')).toBe('da nang cam le');
  });

  it('detects duplicate by normalized name and district, ignoring REJECTED', () => {
    const existing = [
      { id: 1, name: 'Bãi biển Mỹ Khê', district: 'Sơn Trà', status: 'APPROVED' },
      { id: 2, name: 'Quán Cũ', district: 'Hải Châu', status: 'REJECTED' },
    ];

    expect(
      findDuplicatePlace({ name: 'bai bien my khe', district: 'Son Tra' }, existing)?.id,
    ).toBe(1);
    expect(
      findDuplicatePlace({ name: 'Quán Cũ', district: 'Hải Châu' }, existing),
    ).toBeNull();
  });

  it('detects duplicate by nearby coordinates and similar name', () => {
    const existing = [
      {
        id: 10,
        name: 'Cà Phê Sông Hàn',
        district: 'Hải Châu',
        latitude: 16.0678,
        longitude: 108.2208,
        status: 'PENDING',
      },
    ];

    expect(() =>
      assertNoDuplicatePlace(
        {
          name: 'Quán Cà Phê Sông Hàn Đà Nẵng',
          district: 'Hải Châu',
          latitude: 16.0679,
          longitude: 108.2209,
        },
        existing,
        'Quán ăn/ẩm thực',
      ),
    ).toThrow(ConflictException);
  });
});
