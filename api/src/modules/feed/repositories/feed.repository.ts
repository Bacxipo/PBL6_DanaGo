import { timeToMinutes } from '../../../shared/utils/time.utils';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service';
import { CreateFeedPostDto, CreateFeedCommentDto } from '../dto/create-feed-post.dto';
import { ContentStatus, FeedPostType, FeedReactionType, Prisma } from '@prisma/client';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

const feedPostInclude = {
  images: true,
  user: {
    select: { id: true, username: true, fullName: true, avatarUrl: true },
  },
  destination: { include: { category: true } },
  _count: { select: { likes: true, comments: true } },
} satisfies Prisma.FeedPostInclude;

@Injectable()
export class FeedRepository {
  constructor(private readonly prisma: PrismaService) { }

  async createPost(userId: number, dto: CreateFeedPostDto, coordinates: { latitude: number; longitude: number } | null = null,) {
    return this.prisma.$transaction(async (tx) => {
      let destinationId = dto.destinationId;
      if (dto.postType === FeedPostType.NEW_DESTINATION) {
        if (!dto.proposal) throw new BadRequestException('Missing destination information.');
        const input = dto.proposal;
        const [opening, closing] = (input.openHours ?? '').split(' - ');
        const destination = await tx.destination.create({
          data: {
            name: input.name.trim(),
            description: input.description?.trim(),
            district: input.district.trim(),
            categoryId: input.categoryId,
            addressUrl: input.addressUrl,
            latitude: coordinates?.latitude,
            longitude: coordinates?.longitude,
            ticketPrice: input.ticketPrice,
            openHours: input.openHours,
            openTime: timeToMinutes(opening),
            closeTime: timeToMinutes(closing),
            status: ContentStatus.PENDING,
            createdBy: userId,
            images: { create: (dto.images ?? []).map((imageUrl) => ({ imageUrl, uploadedBy: userId })) },
          },
        });
        destinationId = destination.id;
      }
      return tx.feedPost.create({
        data: {
          userId,
          content: dto.content.trim(),
          destinationId,
          postType: dto.postType ?? FeedPostType.NORMAL,
          status: ContentStatus.PENDING,
          images: { create: (dto.images ?? []).map((imageUrl) => ({ imageUrl })) },
        },
        include: feedPostInclude,
      });
    });
  }

  async attachImages(postId: number, userId: number, destinationId: number | null, urls: string[]) {
    return this.prisma.$transaction(async (tx) => {
      if (urls.length) {
        await tx.feedPostImage.createMany({
          data: urls.map((imageUrl) => ({ postId, imageUrl })),
        });
        if (destinationId !== null) {
          await tx.destinationImage.createMany({
            data: urls.map((imageUrl) => ({ destinationId, uploadedBy: userId, imageUrl })),
          });
        }
      }
      return tx.feedPost.findUniqueOrThrow({ where: { id: postId }, include: feedPostInclude });
    });
  }

  async rollbackCreatedPost(postId: number, newDestinationId: number | null) {
    await this.prisma.$transaction(async (tx) => {
      await tx.feedPost.delete({ where: { id: postId } });
      if (newDestinationId !== null) {
        await tx.destination.delete({ where: { id: newDestinationId } });
      }
    });
  }

  async moderatePost(id: number, status: ContentStatus) {
    if (
      status !== ContentStatus.APPROVED &&
      status !== ContentStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Chỉ được duyệt hoặc từ chối bài viết.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const post = await tx.feedPost.findUnique({
        where: { id },
        include: feedPostInclude,
      });

      if (!post) {
        throw new NotFoundException('Không tìm thấy bài viết.');
      }

      const previousStatus = post.status;

      // Gọi lại cùng trạng thái: không đổi gì.
      if (previousStatus === status) {
        return { post, previousStatus };
      }

      const isNewDestination =
        post.postType === FeedPostType.NEW_DESTINATION;

      if (isNewDestination && post.destinationId === null) {
        throw new BadRequestException('Post has no linked destination.');
      }

      // Cho phép gỡ bài đã duyệt (APPROVED -> REJECTED) và duyệt lại bài đã từ chối.
      // Chỉ cập nhật nếu trạng thái vẫn là trạng thái vừa đọc, tránh hai admin xử lý cùng lúc.
      const claimed = await tx.feedPost.updateMany({
        where: {
          id,
          status: previousStatus,
        },
        data: { status },
      });

      if (claimed.count !== 1) {
        throw new ConflictException(
          'Bài viết vừa được người khác xử lý. Vui lòng tải lại.',
        );
      }

      const updated = await tx.feedPost.findUniqueOrThrow({
        where: { id },
        include: feedPostInclude,
      });
      return { post: updated, previousStatus };
    });
  }

  async findAllPosts(
    status?: ContentStatus,
    currentUserId?: number,
    authorId?: number,
    limit?: number,
    cursor?: number,
    postType?: FeedPostType,
    search?: string,
  ) {
      const q = search?.trim();
      const validType =
        postType && Object.values(FeedPostType).includes(postType) ? postType : undefined;

      const posts = await this.prisma.feedPost.findMany({
        where: {
          status: authorId === undefined ? (status ?? ContentStatus.APPROVED) : status,
          userId: authorId,
          ...(validType ? { postType: validType } : {}),
          ...(q
            ? {
                OR: [
                  { content: { contains: q, mode: 'insensitive' } },
                  { destination: { name: { contains: q, mode: 'insensitive' } } },
                  { user: { fullName: { contains: q, mode: 'insensitive' } } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        ...(limit ? { take: limit } : {}),
        include: {
          ...feedPostInclude,
          likes: { select: { userId: true, reactionType: true } },
        },
      });

      return posts.map(({ likes, ...post }) => {
        const reactionCounts: Partial<Record<FeedReactionType, number>> = {};
        let myReaction: FeedReactionType | null = null;
        for (const like of likes) {
          reactionCounts[like.reactionType] = (reactionCounts[like.reactionType] ?? 0) + 1;
          if (currentUserId && like.userId === currentUserId) {
            myReaction = like.reactionType;
          }
        }
        return {
          ...post,
          isLiked: myReaction !== null,
          myReaction,
          reactionCounts,
        };
      });
    }

  async findPostById(id: number) {
      return this.prisma.feedPost.findUnique({
        where: { id },
        include: feedPostInclude,
      });
    }

  async hasStorageReference(imageUrl: string): Promise < boolean > {
      const postImageCount = await this.prisma.feedPostImage.count({ where: { imageUrl } });
      return postImageCount > 0;
    }

  async setAcceptedComment(postId: number, commentId: number | null) {
      return this.prisma.feedPost.update({
        where: { id: postId },
        data: { acceptedCommentId: commentId },
        select: { id: true, acceptedCommentId: true },
      });
    }

  async getReactionsByPostId(postId: number) {
      return this.prisma.feedLike.findMany({
        where: { postId },
        orderBy: { createdAt: 'desc' },
        select: {
          userId: true,
          reactionType: true,
          createdAt: true,
          user: {
            select: { id: true, username: true, fullName: true, avatarUrl: true },
          },
        },
      });
    }

  async toggleLike(postId: number, userId: number, type?: FeedReactionType) {
      const existingLike = await this.prisma.feedLike.findUnique({
        where: { postId_userId: { postId, userId } },
      });

      let liked = false;
      let reactionType: FeedReactionType | null = null;
      let isNewReaction = false;

      if (existingLike) {
        if (!type || existingLike.reactionType === type) {
          await this.prisma.feedLike.delete({
            where: { postId_userId: { postId, userId } },
          });
        } else {
          await this.prisma.feedLike.update({
            where: { postId_userId: { postId, userId } },
            data: { reactionType: type },
          });
          liked = true;
          reactionType = type;
        }
      } else {
        const nextType = type ?? FeedReactionType.LIKE;
        await this.prisma.feedLike.create({
          data: { postId, userId, reactionType: nextType },
        });
        liked = true;
        reactionType = nextType;
        isNewReaction = true;
      }

      const [grouped, post] = await Promise.all([
        this.prisma.feedLike.groupBy({
          by: ['reactionType'],
          where: { postId },
          _count: { _all: true },
        }),
        isNewReaction
          ? this.prisma.feedPost.findUnique({
              where: { id: postId },
              select: { userId: true },
            })
          : Promise.resolve(null),
      ]);

      const reactionCounts: Partial<Record<FeedReactionType, number>> = {};
      let totalLikes = 0;
      for (const row of grouped) {
        reactionCounts[row.reactionType] = row._count._all;
        totalLikes += row._count._all;
      }

      return {
        liked,
        reactionType,
        reactionCounts,
        totalLikes,
        postUserId: post?.userId ?? null,
        isNewReaction,
      };
    }

  async addComment(postId: number, userId: number, dto: CreateFeedCommentDto) {
      const comment = await this.prisma.feedComment.create({
        data: {
          postId,
          userId,
          content: dto.content,
        },
        include: {
          user: { select: { id: true, username: true, fullName: true, avatarUrl: true, supabaseId: true } },
        },
      });

      const post = await this.prisma.feedPost.findUnique({
        where: { id: postId },
        select: { userId: true },
      });

      const { supabaseId, ...user } = comment.user;
      return {
        comment: { ...comment, user: { ...user, authProvider: supabaseId ? 'google' : 'password' } },
        postUserId: post?.userId ?? null,
      };
    }

  async getCommentsByPostId(postId: number) {
      const comments = await this.prisma.feedComment.findMany({
        where: { postId },
        orderBy: { createdAt: 'asc' },
        include: {
          user: { select: { id: true, username: true, fullName: true, avatarUrl: true, supabaseId: true } },
        },
      });
      return comments.map((comment) => {
        const { supabaseId, ...user } = comment.user;
        return { ...comment, user: { ...user, authProvider: supabaseId ? 'google' : 'password' } };
      });
    }

  async findCommentById(id: number) {
      return this.prisma.feedComment.findUnique({
        where: { id },
        select: { id: true, userId: true, postId: true },
      });
    }

  async updateComment(id: number, content: string) {
      const comment = await this.prisma.feedComment.update({
        where: { id },
        data: { content },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              avatarUrl: true,
              supabaseId: true,
            },
          },
        },
      });

      const { supabaseId, ...user } = comment.user;
      return {
        ...comment,
        user: { ...user, authProvider: supabaseId ? 'google' : 'password' },
      };
    }

  async deleteComment(id: number) {
      return this.prisma.feedComment.delete({ where: { id } });
    }

  async deletePost(id: number) {
      return this.prisma.feedPost.delete({
        where: { id },
      });
    }

  async updatePostContent(postId: number, content: string) {
      await this.prisma.feedPost.update({
        where: { id: postId },
        data: {
          content,
          status: ContentStatus.PENDING,
        },
      });
      return this.findPostById(postId);
    }
  }
