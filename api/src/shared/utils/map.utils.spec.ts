import { extractCoordinates } from './map.utils';

describe('extractCoordinates', () => {
  it('trích xuất latitude và longitude từ Google Maps URL', () => {
    const url = 'https://www.google.com/maps/place/Da+Nang/@16.047079,108.206230!3d16.0544068!4d108.2021667';
    expect(extractCoordinates(url)).toEqual({
      latitude: 16.0544068,
      longitude: 108.2021667,
    });
  });

  it('hỗ trợ tọa độ âm hợp lệ', () => {
    expect(extractCoordinates('!3d-33.8688!4d-151.2093')).toEqual({
      latitude: -33.8688,
      longitude: -151.2093,
    });
  });

  it('trả về null khi URL không khớp hoặc tọa độ vượt biên', () => {
    expect(extractCoordinates('https://maps.google.com/?q=danang')).toBeNull();
    expect(extractCoordinates('!3d91.0!4d108.2')).toBeNull();
    expect(extractCoordinates('!3d16.0!4d181.0')).toBeNull();
  });
});
