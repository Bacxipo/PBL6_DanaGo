const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

function getAuthHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? sessionStorage.getItem('accessToken') : null;
  if (!token) {
    throw new Error('Vui lòng đăng nhập để sử dụng Trợ lý AI DanaGO.');
  }
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export interface ChatSessionSummary {
  id: number;
  title?: string;
  updatedAt: string;
  messages?: { id: number; sender: string; message: string; createdAt: string }[];
}

export interface SendChatPayload {
  message: string;
  sessionId?: number | null;
}

export async function sendAiChatMessage(payload: SendChatPayload) {
  const body: Record<string, any> = {
    message: payload.message,
  };
  if (payload.sessionId) body.sessionId = payload.sessionId;

  const res = await fetch(`${API_BASE_URL}/ai/chat`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để sử dụng Trợ lý AI.');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message || `Không thể gửi tin nhắn (${res.status})`);
  }
  return res.json();
}

export async function getAiChatSessions(): Promise<ChatSessionSummary[]> {
  if (typeof window === 'undefined' || !sessionStorage.getItem('accessToken')) {
    return [];
  }
  const res = await fetch(`${API_BASE_URL}/ai/sessions`, {
    headers: getAuthHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) return [];
  return res.json();
}

export async function getAiChatSessionDetail(sessionId: number) {
  const res = await fetch(`${API_BASE_URL}/ai/sessions/${sessionId}`, {
    headers: getAuthHeaders(),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Không thể tải chi tiết hội thoại');
  return res.json();
}

export async function deleteAiChatSession(sessionId: number) {
  const res = await fetch(`${API_BASE_URL}/ai/sessions/${sessionId}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!res.ok) throw new Error('Không thể xóa hội thoại');
  return res.json();
}
