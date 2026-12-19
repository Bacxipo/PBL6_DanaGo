import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { SupabaseStorageService } from '../../src/shared/storage/supabase-storage.service';

export async function createTestApp(): Promise<{
  app: INestApplication;
  module: TestingModule;
}> {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(SupabaseStorageService)
    .useValue({
      uploadFile: jest
        .fn()
        .mockResolvedValue('https://storage.test.local/mock-file.jpg'),
      deleteFileByUrl: jest.fn().mockResolvedValue(undefined),
    })
    .compile();

  const app = module.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  await app.init();
  return { app, module };
}
