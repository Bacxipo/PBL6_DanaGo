import { apiRequest } from './api-client';

export interface FeedCategory {
    id: number;
    name: string;
}

export function getFeedCategories(): Promise<FeedCategory[]> {
    return apiRequest<FeedCategory[]>('/destinations/categories');
}

export type FeedReactionType =
    | 'LIKE'
    | 'LOVE'
    | 'HAHA'
    | 'WOW'
    | 'SAD'
    | 'ANGRY';

export type FeedPostType =
    | 'NORMAL'
    | 'QUESTION'
    | 'NEW_DESTINATION';

export interface FeedPost {
    id: number;
    userId: number;
    destinationId: number | null;
    content: string;
    postType: FeedPostType;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    createdAt: string;
    updatedAt: string;
    images: {
        id: number;
        imageUrl: string;
    }[];
    user: {
        id: number;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
        email: string;
        phoneNumber?: string | null;
        bio?: string | null;
    };
    destination: {
        id: number;
        name: string;
        district: string;
        description: string | null;
        openHours: string | null;
        ticketPrice: string | null;
        status: 'PENDING' | 'APPROVED' | 'REJECTED';
        category: FeedCategory | null;
    } | null;
    _count: {
        likes: number;
        comments: number;
    };
    isLiked?: boolean;
    myReaction?: FeedReactionType | null;
    reactionCounts?: Partial<Record<FeedReactionType, number>>;
    acceptedCommentId?: number | null;
}

export interface FeedComment {
    id: number;
    postId: number;
    userId: number;
    content: string;
    createdAt: string;
    user: {
        authProvider: 'google' | 'password';
        id: number;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
    };
}

export interface DestinationProposalInput {
    name: string;
    district: string;
    description?: string;
    categoryId?: number;
    addressUrl?: string;
    ticketPrice?: string;
    openHours?: string;
}

export interface CreateFeedPostInput {
    content: string;
    postType?: FeedPostType;
    destinationId?: number;
    images?: string[];
    proposal?: DestinationProposalInput;
}

export function createFeedPost(
    body: Omit<CreateFeedPostInput, 'images'>,
    files: File[],
    token: string,
): Promise<FeedPost> {
    const formData = new FormData();
    formData.append('data', JSON.stringify(body));
    for (const file of files) {
        formData.append('files', file);
    }
    return apiRequest<FeedPost>('/feed/posts', {
        method: 'POST',
        body: formData,
        token,
    });
}

export function deleteFeedPost(postId: number, token: string) {
    return apiRequest(`/feed/posts/${postId}`, {
        method: 'DELETE',
        token,
    });
}

export function getFeedPosts(
    token?: string | null,
    params?: {
        limit?: number;
        cursor?: number;
        postType?: FeedPostType;
        search?: string;
    },
): Promise<FeedPost[]> {
    const query = new URLSearchParams();
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.cursor) query.set('cursor', String(params.cursor));
    if (params?.postType) query.set('postType', params.postType);
    if (params?.search?.trim()) query.set('search', params.search.trim());
    const qs = query.toString();
    return apiRequest<FeedPost[]>(`/feed/posts${qs ? `?${qs}` : ''}`, { token });
}

export function acceptFeedComment(
    postId: number,
    commentId: number | null,
    token: string,
) {
    return apiRequest<{ id: number; acceptedCommentId: number | null }>(
        `/feed/posts/${postId}/accept-comment`,
        {
            method: 'PATCH',
            body: { commentId },
            token,
        },
    );
}

export function getMyFeedPosts(token: string): Promise<FeedPost[]> {
    return apiRequest<FeedPost[]>('/feed/posts/mine', { token });
}

export function getUserFeedPosts(userId: number, token?: string | null): Promise<FeedPost[]> {
    return apiRequest<FeedPost[]>(`/feed/users/${userId}/posts`, { token });
}

export function moderateFeedPost(
    postId: number,
    status: 'APPROVED' | 'REJECTED',
    token: string,
): Promise<FeedPost> {
    return apiRequest<FeedPost>(
        `/feed/posts/${postId}/status`,
        {
            method: 'PATCH',
            body: { status },
            token,
        },
    );
}


export interface FeedReactionItem {
    userId: number;
    reactionType: FeedReactionType;
    createdAt: string;
    user: {
        id: number;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
    };
}

export function getFeedPostReactions(
    postId: number,
    token?: string | null,
): Promise<FeedReactionItem[]> {
    return apiRequest<FeedReactionItem[]>(`/feed/posts/${postId}/reactions`, {
        token,
    });
}

export function toggleFeedLike(postId: number, token: string, type?: FeedReactionType) {
    return apiRequest<{
        liked: boolean;
        myReaction: FeedReactionType | null;
        reactionCounts: Partial<Record<FeedReactionType, number>>;
        totalLikes: number;
    }>(
        `/feed/posts/${postId}/like`,
        {
            method: 'POST',
            ...(type ? { body: { type } } : {}),
            token,
        },
    );
}

export function getFeedComments(postId: number) {
    return apiRequest<FeedComment[]>(
        `/feed/posts/${postId}/comments`,
    );
}

export function createFeedComment(
    postId: number,
    content: string,
    token: string,
    replyToUserId?: number,
) {
    return apiRequest<FeedComment>(
        `/feed/posts/${postId}/comments`,
        {
            method: 'POST',
            body: replyToUserId ? { content, replyToUserId } : { content },
            token,
        },
    );
}

export function updateFeedComment(
    commentId: number,
    content: string,
    token: string,
) {
    return apiRequest<FeedComment>(`/feed/comments/${commentId}`, {
        method: 'PATCH',
        body: { content },
        token,
    });
}

export function deleteFeedComment(commentId: number, token: string) {
    return apiRequest<{ message: string; id: number }>(
        `/feed/comments/${commentId}`,
        { method: 'DELETE', token },
    );
}

export function updateFeedPost(
    postId: number,
    content: string,
    token: string,
): Promise<FeedPost> {
    return apiRequest<FeedPost>(`/feed/posts/${postId}`, {
        method: 'PATCH',
        body: { content },
        token,
    });
}
