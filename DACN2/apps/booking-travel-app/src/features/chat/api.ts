import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";

import { apiClient } from "@/services/api-client";

export type Conversation = {
  id: string;
  userId: string;
  ownerId: string;
  hotelId: string;
  createdAt: string;
  updatedAt: string;
  aiAwaitingOwner: boolean;
  aiHandoffReason: string | null;
  aiHandoffAt: string | null;
  hotel: { id: string; name: string; coverImageUrl: string | null };
  user: { id: string; fullName: string; avatarUrl: string | null };
  owner: { id: string; fullName: string; avatarUrl: string | null };
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  isAiGenerated: boolean;
  content: string;
  type?: "TEXT" | "IMAGE" | "FILE" | "LOCATION" | "BOOKING_CARD";
  payload?: BookingCard | ChatLocation | null;
  attachment?: { id: string; fileName: string; mimeType: string; sizeBytes: number } | null;
  createdAt: string;
  readAt: string | null;
  sender: { id: string; fullName: string; avatarUrl: string | null };
};

export type BookingCard = {
  id: string;
  code: string;
  hotelNameSnapshot: string;
  roomNameSnapshot: string;
  checkIn: string;
  checkOut: string;
  status: string;
};

export type ChatLocation = { latitude: number; longitude: number };
export type AttachmentInput =
  | { kind: "MEDIA" | "BOOKING_CARD"; id: string }
  | ({ kind: "LOCATION" } & ChatLocation);

export type ConversationSummary = Conversation & {
  lastMessage: ChatMessage | null;
  unreadCount: number;
};

export type AiDraft = {
  id: string;
  status: 'PENDING' | 'HANDOFF';
  answer: string | null;
  handoffReason: string | null;
  sourceRefs: { sourceType: string; version: number }[];
  sourceMessage: { content: string; createdAt: string };
};

export function useCreateConversation() {
  return useMutation({
    mutationFn: async (hotelId: string) =>
      (await apiClient.post<Conversation>("/conversations", { hotelId })).data,
  });
}

export function useConversation(id?: string) {
  return useQuery({
    queryKey: ["conversation", id],
    queryFn: async () =>
      (await apiClient.get<Conversation>(`/conversations/${id}`)).data,
    enabled: Boolean(id),
  });
}

export function useConversations(enabled = true) {
  return useInfiniteQuery({
    queryKey: ["conversations"],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      (
        await apiClient.get<ConversationSummary[]>("/conversations", {
          params: { page: pageParam, limit: 20 },
        })
      ).data,
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === 20 ? pages.length + 1 : undefined,
    enabled,
    refetchInterval: enabled ? 15_000 : false,
  });
}

export function useConversationMessages(id?: string) {
  return useQuery({
    queryKey: ["conversation", id, "messages"],
    queryFn: async () =>
      (await apiClient.get<ChatMessage[]>(`/conversations/${id}/messages`))
        .data,
    enabled: Boolean(id),
  });
}

export function conversationError(error: unknown, fallback: string) {
  if (!isAxiosError<{ message?: string | string[] }>(error)) return fallback;
  const message = error.response?.data?.message;
  return Array.isArray(message) ? message.join("\n") : message || fallback;
}
