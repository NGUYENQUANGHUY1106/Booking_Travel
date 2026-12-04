import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";

import { refreshApiSession, useTravelerStore } from "@/features/traveler/store";
import { resolveApiBaseUrl } from "@/services/api-client";
import type { AttachmentInput, ChatMessage } from "./api";

export type ReadReceipt = {
  conversationId: string;
  readerId: string;
  readAt: string;
  count: number;
};

type SocketAck =
  | { ok: true; message?: ChatMessage; receipt?: ReadReceipt }
  | { ok: false; error: string };

const DEFAULT_SOCKET_URL = "http://localhost:3000";

function socketUrl() {
  const configured = process.env.EXPO_PUBLIC_SOCKET_URL ?? DEFAULT_SOCKET_URL;
  return resolveApiBaseUrl(configured).replace(/\/api\/?$/, "");
}

export function useConversationRealtime(
  conversationId: string | undefined,
  onMessage: (message: ChatMessage) => void,
  onRead?: (receipt: ReadReceipt) => void,
) {
  const session = useTravelerStore((state) => state.session);
  const queryClient = useQueryClient();
  const accessToken = session?.mode === "api" ? session.accessToken : undefined;
  const currentUserId = session?.mode === "api" ? session.userId : undefined;
  const socketRef = useRef<Socket | null>(null);
  const pendingRequest = useRef<{ content: string; id: string } | null>(null);
  const [connected, setConnected] = useState(false);
  const [joined, setJoined] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!conversationId || !accessToken) return;

    const socket = io(`${socketUrl()}/chat`, {
      auth: { token: accessToken },
      transports: ["websocket"],
    });
    socketRef.current = socket;
    let refreshing = false;

    const markRead = async () => {
      const response = (await socket
        .timeout(10_000)
        .emitWithAck("conversation:read", { conversationId })) as SocketAck;
      if (!response.ok) throw new Error(response.error);
      if (response.receipt) onRead?.(response.receipt);
    };

    const join = async () => {
      setConnected(true);
      setError("");
      try {
        const response = (await socket
          .timeout(10_000)
          .emitWithAck("conversation:join", { conversationId })) as SocketAck;
        if (!response.ok) throw new Error(response.error);
        setJoined(true);
        await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId, "messages"] });
        await markRead();
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      } catch (joinError) {
        setError(
          joinError instanceof Error
            ? joinError.message
            : "Không thể tham gia cuộc trò chuyện.",
        );
      }
    };
    const disconnect = () => {
      setConnected(false);
      setJoined(false);
    };
    const connectionError = async (connectionIssue: Error) => {
      disconnect();
      if (
        refreshing ||
        !connectionIssue.message.toLowerCase().includes("access token")
      ) {
        setError(connectionIssue.message);
        return;
      }
      refreshing = true;
      const refreshedToken = await refreshApiSession();
      refreshing = false;
      if (!refreshedToken) {
        setError("Phiên đăng nhập đã hết hạn.");
        return;
      }
      socket.auth = { token: refreshedToken };
      socket.connect();
    };
    const socketError = (payload: { message?: string } | string) => {
      setError(
        typeof payload === "string"
          ? payload
          : payload.message || "Kết nối chat gặp lỗi.",
      );
    };
    const receiveMessage = (message: ChatMessage) => {
      onMessage(message);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      if (message.senderId !== currentUserId) {
        void markRead().catch((readError: unknown) => {
          setError(
            readError instanceof Error
              ? readError.message
              : "Không thể cập nhật trạng thái đã đọc.",
          );
        });
      }
    };

    socket.on("connect", join);
    socket.on("disconnect", disconnect);
    socket.on("connect_error", connectionError);
    socket.on("exception", socketError);
    socket.on("message:new", receiveMessage);
    socket.on("conversation:ai-status", () => {
      void queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
      void queryClient.invalidateQueries({ queryKey: ["owner-ai-drafts", conversationId] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    });
    if (onRead) socket.on("conversation:read", (receipt: ReadReceipt) => { onRead(receipt); void queryClient.invalidateQueries({ queryKey: ["conversations"] }); });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setJoined(false);
    };
  }, [accessToken, conversationId, currentUserId, onMessage, onRead, queryClient]);

  const send = useCallback(
    async (content: string | AttachmentInput) => {
      const socket = socketRef.current;
      if (!socket || !joined) return undefined;
      const text = typeof content === "string";
      const normalizedContent = text ? content.trim() : "";
      if (text && !normalizedContent) return undefined;
      if (text && pendingRequest.current?.content !== normalizedContent) {
        pendingRequest.current = {
          content: normalizedContent,
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`,
        };
      }
      const payload = text
        ? { content: normalizedContent, requestId: pendingRequest.current?.id }
        : content;

      setSending(true);
      setError("");
      try {
        const response = (await socket
          .timeout(10_000)
          .emitWithAck(text ? "message:send" : "message:attachment", {
            conversationId,
            ...payload,
          })) as SocketAck;
        if (!response.ok) throw new Error(response.error);
        if (response.message) onMessage(response.message);
        if (text) pendingRequest.current = null;
        return response.message;
      } catch (sendError) {
        setError(
          sendError instanceof Error
            ? sendError.message
            : "Không thể gửi tin nhắn.",
        );
        return undefined;
      } finally {
        setSending(false);
      }
    },
    [conversationId, joined, onMessage],
  );

  return { connected: connected && joined, sending, error, send };
}
