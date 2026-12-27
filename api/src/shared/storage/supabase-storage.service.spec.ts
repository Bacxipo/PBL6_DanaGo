import { BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { SupabaseStorageService } from './supabase-storage.service';

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(),
}));

describe('SupabaseStorageService', () => {
  let service: SupabaseStorageService;
  let bucketMock: {
    upload: jest.Mock;
    getPublicUrl: jest.Mock;
    remove: jest.Mock;
  };

  const originalSupabaseUrl = process.env.SUPABASE_URL;
  const originalSupabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    process.env.SUPABASE_URL = 'https://test.supabase.local';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
    bucketMock = {
      upload: jest.fn(),
      getPublicUrl: jest.fn().mockReturnValue({ data: { publicUrl: 'https://cdn.test/img.jpg' } }),
      remove: jest.fn(),
    };
    (createClient as jest.Mock).mockReturnValue({
      storage: { from: jest.fn().mockReturnValue(bucketMock) },
    });
    service = new SupabaseStorageService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalSupabaseUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalSupabaseUrl;
    if (originalSupabaseKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalSupabaseKey;
  });

  it('ném BadRequestException khi thiếu file hoặc sai định dạng ảnh', async () => {
    await expect(service.uploadFile(undefined as any)).rejects.toThrow(BadRequestException);
    await expect(
      service.uploadFile({ mimetype: 'application/pdf', originalname: 'a.pdf', buffer: Buffer.from('') } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('upload thành công trả về publicUrl và ném InternalServerErrorException khi Supabase lỗi', async () => {
    const file = { mimetype: 'image/png', originalname: 'a b.png', buffer: Buffer.from('x') } as any;

    bucketMock.upload.mockResolvedValueOnce({ error: null });
    await expect(service.uploadFile(file, 'bucket', 'folder')).resolves.toBe('https://cdn.test/img.jpg');

    bucketMock.upload.mockResolvedValueOnce({ error: { message: 'boom' } });
    await expect(service.uploadFile(file)).rejects.toThrow(InternalServerErrorException);
  });

  it('deleteFileByUrl xử lý URL hợp lệ, URL sai bucket và lỗi remove', async () => {
    expect(await service.deleteFileByUrl('https://cdn.test/other_bucket/a.jpg', 'destination_image')).toBe(false);

    bucketMock.remove.mockResolvedValueOnce({ error: null });
    expect(
      await service.deleteFileByUrl('https://cdn.test/destination_image/folder/a%20b.jpg', 'destination_image'),
    ).toBe(true);
    expect(bucketMock.remove).toHaveBeenCalledWith(['folder/a b.jpg']);

    bucketMock.remove.mockResolvedValueOnce({ error: { message: 'fail' } });
    expect(
      await service.deleteFileByUrl('https://cdn.test/destination_image/a.jpg', 'destination_image'),
    ).toBe(false);
  });
});
