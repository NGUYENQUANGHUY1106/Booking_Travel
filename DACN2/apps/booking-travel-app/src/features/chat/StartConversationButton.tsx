import { router } from "expo-router";
import { useState } from "react";

import { useTravelerStore } from "@/features/traveler/store";
import { colors } from "@/features/traveler/theme";
import { Button, T, go } from "@/features/traveler/ui";
import { conversationError, useCreateConversation } from "./api";

export function StartConversationButton({ hotelId }: { hotelId: string }) {
  const session = useTravelerStore((state) => state.session);
  const createConversation = useCreateConversation();
  const [error, setError] = useState("");
  const authenticated = session?.mode === "api";
  const canChat = authenticated &&
    (session.role === "USER" || session.role === "HOTEL_OWNER");

  const start = async () => {
    if (!authenticated) {
      router.push({ pathname: "/auth/[id]", params: { id: "login", returnTo: "hotel-chat", hotelId } });
      return;
    }
    if (!canChat) return;

    setError("");
    try {
      const conversation = await createConversation.mutateAsync(hotelId);
      go("chat-detail", { conversationId: conversation.id, hotelId });
    } catch (cause) {
      setError(
        conversationError(cause, "Không thể tạo cuộc trò chuyện lúc này."),
      );
    }
  };

  return (
    <>
      <Button
        disabled={createConversation.isPending || (authenticated && !canChat)}
        label={
          createConversation.isPending
            ? "Đang mở cuộc trò chuyện..."
            : canChat
              ? "Liên hệ khách sạn"
              : authenticated
                ? "Tài khoản quản trị không hỗ trợ chat"
                : "Đăng nhập để trò chuyện"
        }
        onPress={() => void start()}
        secondary
      />
      {error ? (
        <T accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </T>
      ) : null}
    </>
  );
}
