const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/$/, "");

export type CommunityPost = {
  id: string;
  userId: string;
  username: string;
  body: string;
  spoiler: boolean;
  postType: "discussion" | "poll";
  status: "published" | "hidden" | "removed";
  likesCount: number;
  commentsCount: number;
  likedByMe: boolean;
  isOwner: boolean;
  createdAt: string;
};

export type CommunityComment = {
  id: string;
  userId: string;
  username: string;
  body: string;
  spoiler: boolean;
  createdAt: string;
};

export type Notification = {
  id: string;
  kind: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};

async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...options.headers },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(payload.error?.message ?? "The community service could not complete the request.");
  }
  return response.json() as Promise<T>;
}

export const communityApi = {
  listPosts: () => requestJson<{ results: CommunityPost[] }>("/community/posts"),
  createPost: (input: { body: string; spoiler: boolean; movieId?: number }) =>
    requestJson<{ post: CommunityPost }>("/community/posts", { method: "POST", body: JSON.stringify(input) }),
  setLike: (postId: string, liked: boolean) =>
    requestJson<{ liked: boolean; count: number }>(`/community/posts/${postId}/like`, { method: liked ? "PUT" : "DELETE" }),
  listComments: (postId: string) =>
    requestJson<{ results: CommunityComment[] }>(`/community/posts/${postId}/comments`),
  createComment: (postId: string, input: { body: string; spoiler: boolean }) =>
    requestJson<{ comment: CommunityComment }>(`/community/posts/${postId}/comments`, { method: "POST", body: JSON.stringify(input) }),
  follow: (userId: string, following: boolean) =>
    requestJson<{ following: boolean }>(`/users/${userId}/follow`, { method: following ? "PUT" : "DELETE" }),
  listNotifications: () => requestJson<{ results: Notification[] }>("/notifications"),
  markNotificationsRead: () => requestJson<{ markedRead: boolean }>("/notifications/read", { method: "PUT" }),
  report: (input: { targetType: "review" | "comment" | "post" | "user"; targetId: string; reason: "spam" | "abuse" | "spoiler" | "misinformation" | "other"; details?: string }) =>
    requestJson<{ report: { id: string; status: string } }>("/reports", { method: "POST", body: JSON.stringify(input) }),
  adminSummary: () => requestJson<{ users: number; posts: number; reviews: number; reports: number; openReports: number }>("/admin/summary"),
  adminReports: () => requestJson<{ results: Array<{ id: string; targetType: string; targetId: string; reason: string; details: string; status: string; createdAt: string }> }>("/admin/reports"),
  resolveReport: (id: string, status: "reviewing" | "resolved" | "dismissed") =>
    requestJson<{ report: { id: string; status: string } }>(`/admin/reports/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  moderatePost: (id: string, status: "hidden" | "removed" | "published") =>
    requestJson<{ post: CommunityPost }>(`/admin/posts/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
};
