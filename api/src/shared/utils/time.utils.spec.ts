import { timeToMinutes } from './time.utils';

describe('timeToMinutes', () => {
  it('chuyển đổi giờ HH:mm hợp lệ sang phút', () => {
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('08:30')).toBe(510);
    expect(timeToMinutes('23:59')).toBe(1439);
    expect(timeToMinutes(' 09:05 ')).toBe(545);
  });

  it('trả về null với định dạng không hợp lệ hoặc undefined', () => {
    expect(timeToMinutes(undefined)).toBeNull();
    expect(timeToMinutes('')).toBeNull();
    expect(timeToMinutes('8:30')).toBeNull();
    expect(timeToMinutes('24:00')).toBeNull();
    expect(timeToMinutes('12:60')).toBeNull();
    expect(timeToMinutes('abc')).toBeNull();
  });
});
