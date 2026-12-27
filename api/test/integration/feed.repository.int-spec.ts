import { ContentStatus, FeedPostType } from '@prisma/client';
import { PrismaService } from '../../src/shared/database/prisma.service';
import { FeedRepository } from '../../src/modules/feed/repositories/feed.repository';
import { createUser } from '../utils/factories';
import { resetDb } from '../utils/prisma-test.helper';

describe('FeedRepository (integration)', () => {
  let prisma: PrismaService;
  let repository: FeedRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new FeedRepository(prisma);
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('tạo post, gắn ảnh, duyệt bài, thích và bình luận', async () => {
    const author = await createUser(prisma);
    const reader = await createUser(prisma);

    const post = await repository.createPost(author.id, {
      content: 'Đà Nẵng rất đẹp',
      postType: FeedPostType.NORMAL,
      images: [],
    });

    await repository.attachImages(post.id, author.id, null, ['https://cdn/f1.jpg']);
    expect(await repository.hasStorageReference('https://cdn/f1.jpg')).toBe(true);

    await repository.moderatePost(post.id, ContentStatus.APPROVED);
    const posts = await repository.findAllPosts(ContentStatus.APPROVED, reader.id);
    expect(posts).toHaveLength(1);

    const likeRes = await repository.toggleLike(post.id, reader.id);
    expect(likeRes.liked).toBe(true);

    const commentRes = await repository.addComment(post.id, reader.id, { content: 'Quá đẹp!' });
    expect(commentRes.comment.content).toBe('Quá đẹp!');

    await repository.deletePost(post.id);
    expect(await repository.findPostById(post.id)).toBeNull();
  });

  it('gỡ bài đã duyệt và duyệt lại bài đã từ chối', async () => {
    const author = await createUser(prisma);
    const post = await repository.createPost(author.id, {
      content: 'Bài sẽ bị gỡ',
      postType: FeedPostType.NORMAL,
      images: [],
    });

    const moderate = (status: ContentStatus) =>
      repository.moderatePost(post.id, status);

    const approved = await moderate(ContentStatus.APPROVED);
    expect(approved.previousStatus).toBe(ContentStatus.PENDING);
    expect(approved.post.status).toBe(ContentStatus.APPROVED);

    const takenDown = await moderate(ContentStatus.REJECTED);
    expect(takenDown.previousStatus).toBe(ContentStatus.APPROVED);
    expect(takenDown.post.status).toBe(ContentStatus.REJECTED);
    const visible = await repository.findAllPosts(ContentStatus.APPROVED);
    expect(visible).toHaveLength(0);

    const again = await moderate(ContentStatus.REJECTED);
    expect(again.previousStatus).toBe(ContentStatus.REJECTED);

    const restored = await moderate(ContentStatus.APPROVED);
    expect(restored.previousStatus).toBe(ContentStatus.REJECTED);
    expect(restored.post.status).toBe(ContentStatus.APPROVED);
  });
});
