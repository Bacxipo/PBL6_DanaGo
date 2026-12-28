import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContentStatus, FeedPostType, NotificationType, UserRole } from '@prisma/client';
import { SupabaseStorageService } from '../../../shared/storage/supabase-storage.service';
import { DestinationService } from '../../destination/services/destination.service';
import { UserService } from '../../identity/services/user.service';
import { NotificationService } from '../../notification/services/notification.service';
import { FeedPostNotFoundException } from '../exceptions/feed-post-not-found.exception';
import { FeedRepository } from '../repositories/feed.repository';
import { FeedService } from './feed.service';

describe('FeedService', () => {
  let service: FeedService;
  let feedRepository: Record<string, jest.Mock>;
  let storageService: { uploadFile: jest.Mock; deleteFileByUrl: jest.Mock };
  let destinationService: Record<string, jest.Mock>;
  let notificationService: { createNotification: jest.Mock };
  let userService: Record<string, jest.Mock>;

  beforeEach(async () => {
    feedRepository = {
      createPost: jest.fn(),
      attachImages: jest.fn(),
      rollbackCreatedPost: jest.fn(),
      findAllPosts: jest.fn(),
      findPostById: jest.fn(),
      moderatePost: jest.fn(),
      toggleLike: jest.fn(),
      addComment: jest.fn(),
      getCommentsByPostId: jest.fn(),
      deletePost: jest.fn(),
      hasStorageReference: jest.fn().mockResolvedValue(false),
      findCommentById: jest.fn(),
      getReactionsByPostId: jest.fn(),
      setAcceptedComment: jest.fn(),
      updateComment: jest.fn(),
      deleteComment: jest.fn(),
      updatePostContent: jest.fn(),
    };
    storageService = {
      uploadFile: jest.fn().mockResolvedValue('https://cdn/feed1.jpg'),
      deleteFileByUrl: jest.fn().mockResolvedValue(true),
    };
    destinationService = {
      categoryExists: jest.fn().mockResolvedValue(true),
      getDestinationById: jest.fn().mockResolvedValue({ id: 1 }),
      imageUrlExists: jest.fn().mockResolvedValue(false),
    };
    notificationService = { createNotification: jest.fn() };
    userService = {
      findDisplayName: jest.fn().mockResolvedValue('Alice'),
      userExists: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FeedService,
        { provide: FeedRepository, useValue: feedRepository },
        { provide: SupabaseStorageService, useValue: storageService },
        { provide: DestinationService, useValue: destinationService },
        { provide: NotificationService, useValue: notificationService },
        { provide: UserService, useValue: userService },
      ],
    }).compile();

    service = module.get(FeedService);
  });

  it('createPostWithImages kiểm tra content rỗng, quá 5 ảnh, và NEW_DESTINATION thiếu ảnh', async () => {
    await expect(
      service.createPostWithImages(1, { content: '  ', postType: FeedPostType.NORMAL } as any, []),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPostWithImages(1, { content: 'hi', postType: FeedPostType.NORMAL } as any, new Array(6).fill({})),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createPostWithImages(
        1,
        { content: 'Đề xuất', postType: FeedPostType.NEW_DESTINATION, proposal: { name: 'A', district: 'B' } } as any,
        [],
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('createPostWithImages rollback post và xóa ảnh đã upload khi attachImages lỗi', async () => {
    feedRepository.createPost.mockResolvedValue({ id: 10, destinationId: null });
    feedRepository.attachImages.mockRejectedValue(new Error('db fail'));

    await expect(
      service.createPostWithImages(
        1,
        { content: 'Đẹp', postType: FeedPostType.NORMAL } as any,
        [{ originalname: 'a.jpg' } as any],
      ),
    ).rejects.toThrow('db fail');

    expect(storageService.deleteFileByUrl).toHaveBeenCalledWith('https://cdn/feed1.jpg', 'feeds_image');
    expect(feedRepository.rollbackCreatedPost).toHaveBeenCalledWith(10, null);
  });

  it('getAllPosts chặn USER thường xem bài PENDING/REJECTED', async () => {
    await expect(service.getAllPosts(ContentStatus.PENDING, 1, UserRole.USER)).rejects.toThrow(ForbiddenException);
    await service.getAllPosts(ContentStatus.PENDING, 1, UserRole.ADMIN);
    expect(feedRepository.findAllPosts).toHaveBeenCalledWith(
      ContentStatus.PENDING,
      1,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    );

    await service.getAllPosts(undefined, 1, UserRole.USER, 5, 20, FeedPostType.QUESTION, '#DaNang');
    expect(feedRepository.findAllPosts).toHaveBeenLastCalledWith(
      ContentStatus.APPROVED,
      1,
      undefined,
      5,
      20,
      FeedPostType.QUESTION,
      '#DaNang',
    );
  });

  it('updatePostStatus gửi notification tương ứng cho chủ bài viết', async () => {
    feedRepository.moderatePost.mockResolvedValue({
      post: { id: 5, userId: 2, status: ContentStatus.APPROVED },
      previousStatus: ContentStatus.PENDING,
    });
    await service.updatePostStatus(5, ContentStatus.APPROVED);
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 2,
        type: NotificationType.COMMUNITY,
        referenceId: 5,
        title: 'Bài viết đã được duyệt',
      }),
    );
  });

  it('updatePostStatus gỡ bài đã duyệt thì báo "đã bị gỡ"', async () => {
    feedRepository.moderatePost.mockResolvedValue({
      post: { id: 5, userId: 2, status: ContentStatus.REJECTED },
      previousStatus: ContentStatus.APPROVED,
    });
    const result = await service.updatePostStatus(5, ContentStatus.REJECTED);
    expect(result).toEqual(
      expect.objectContaining({ id: 5, status: ContentStatus.REJECTED }),
    );
    expect(notificationService.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 2, title: 'Bài viết đã bị gỡ' }),
    );
  });

  it('updatePostStatus bấm lại cùng trạng thái thì không gửi thông báo', async () => {
    feedRepository.moderatePost.mockResolvedValue({
      post: { id: 5, userId: 2, status: ContentStatus.REJECTED },
      previousStatus: ContentStatus.REJECTED,
    });
    await service.updatePostStatus(5, ContentStatus.REJECTED);
    expect(notificationService.createNotification).not.toHaveBeenCalled();
  });

  it('toggleLike, addComment, deletePost, updateComment kiểm tra quyền và trạng thái APPROVED', async () => {
    feedRepository.findPostById.mockResolvedValueOnce({ id: 1, userId: 2, status: ContentStatus.PENDING, images: [] });
    await expect(service.toggleLike(1, 3)).rejects.toThrow(FeedPostNotFoundException);

    feedRepository.findPostById.mockResolvedValue({ id: 1, userId: 2, status: ContentStatus.APPROVED, images: [] });
    feedRepository.toggleLike.mockResolvedValue({
      liked: true,
      reactionType: 'LOVE',
      reactionCounts: { LOVE: 1 },
      totalLikes: 1,
      postUserId: 2,
      isNewReaction: true,
    });
    await expect(service.toggleLike(1, 3, 'LOVE' as any)).resolves.toEqual({
      liked: true,
      myReaction: 'LOVE',
      reactionCounts: { LOVE: 1 },
      totalLikes: 1,
    });
    expect(notificationService.createNotification).toHaveBeenCalled();

    await expect(service.deletePost(1, 99, UserRole.USER)).rejects.toThrow(ForbiddenException);
    await expect(service.deletePost(1, 99, UserRole.ADMIN)).resolves.toEqual({
      message: 'Xóa bài viết thành công.',
      id: 1,
    });

    feedRepository.findCommentById.mockResolvedValueOnce(null);
    await expect(service.updateComment(1, 2, { content: 'x' })).rejects.toThrow(NotFoundException);

    feedRepository.findPostById.mockResolvedValueOnce({
      id: 1,
      userId: 2,
      postType: FeedPostType.QUESTION,
      status: ContentStatus.APPROVED,
      images: [],
    });
    await expect(service.acceptComment(1, 99, 10)).rejects.toThrow(ForbiddenException);

    feedRepository.findPostById.mockResolvedValueOnce({
      id: 1,
      userId: 2,
      postType: FeedPostType.QUESTION,
      status: ContentStatus.APPROVED,
      images: [],
    });
    feedRepository.findCommentById.mockResolvedValueOnce({ id: 10, postId: 1 });
    feedRepository.setAcceptedComment.mockResolvedValueOnce({ id: 1, acceptedCommentId: 10 });
    await expect(service.acceptComment(1, 2, 10)).resolves.toEqual({ id: 1, acceptedCommentId: 10 });

    feedRepository.findPostById.mockResolvedValueOnce({
      id: 1,
      userId: 2,
      status: ContentStatus.APPROVED,
      images: [],
    });
    feedRepository.getReactionsByPostId.mockResolvedValueOnce([
      { userId: 3, reactionType: 'LOVE', user: { id: 3, username: 'u3', fullName: 'User 3', avatarUrl: null } },
    ]);
    await expect(service.getPostReactions(1, 3, UserRole.USER)).resolves.toHaveLength(1);
  });
});
