import { color, space } from "@/theme";
import { useCallback } from "react";
import { ActivityIndicator } from '@/components/feedback';
import { StyleSheet, View } from "react-native";
import { router, type Href, useFocusEffect, usePathname } from "expo-router";

import { useTravelerStore } from "@/features/traveler/store";
import { colors } from "@/features/traveler/theme";
import {
  Card,
  EmptyState,
  T,
  TravelerScaffold,
  go,
} from "@/features/traveler/ui";
import { OwnerScaffold } from "@/features/hotel-owner/components";
import { conversationError, useConversations } from "./api";

function listTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function ConversationListScreen() {
  const pathname = usePathname();
  const customer = pathname.startsWith("/user");
  const ownerWorkspace = pathname.startsWith("/hotel-owner");
  const Frame = ownerWorkspace ? OwnerScaffold : TravelerScaffold;
  const session = useTravelerStore((state) => state.session);
  const authenticated = session?.mode === "api";
  const conversations = useConversations(authenticated);
  const items = conversations.data?.pages.flatMap((page) => page) ?? [];
  const refetchConversations = conversations.refetch;

  useFocusEffect(
    useCallback(() => {
      if (authenticated) void refetchConversations();
    }, [authenticated, refetchConversations]),
  );

  if (!authenticated) {
    return (
      <Frame editorial title="Tin nhắn">
        <EmptyState
          action="Đăng nhập"
          detail="Bạn cần đăng nhập bằng tài khoản thật để xem hội thoại."
          onPress={() => router.push("/auth/login")}
          title="Chưa đăng nhập"
        />
      </Frame>
    );
  }
  if (conversations.isPending) {
    return (
      <Frame editorial title="Tin nhắn">
        <ActivityIndicator color={colors.primary} />
      </Frame>
    );
  }
  if (conversations.isError) {
    return (
      <Frame editorial title="Tin nhắn">
        <EmptyState
          action="Thử lại"
          detail={conversationError(
            conversations.error,
            "Không thể tải danh sách hội thoại.",
          )}
          onPress={() => void conversations.refetch()}
          title="Danh sách tin nhắn gặp lỗi"
        />
      </Frame>
    );
  }
  if (!items.length) {
    return (
      <Frame editorial title="Tin nhắn">
        <EmptyState
          action={session.role === "USER" ? "Khám phá khách sạn" : undefined}
          detail="Các cuộc trò chuyện của bạn sẽ xuất hiện tại đây."
          onPress={session.role === "USER" ? () => go("results") : undefined}
          title="Chưa có cuộc trò chuyện"
        />
      </Frame>
    );
  }

  const openConversation = (conversationId: string) => {
    if (session.role === "HOTEL_OWNER") {
      router.push({
        pathname: "/hotel-owner/screen/[id]",
        params: { id: "chat-detail", conversationId },
      } as Href);
      return;
    }
    go("chat-detail", { conversationId });
  };

  return (
    <Frame editorial title="Tin nhắn">
      {items.map((conversation) => {
        const counterpart =
          session.userId === conversation.ownerId
            ? conversation.user
            : conversation.owner;
        return (
          <Card
            key={conversation.id}
            style={customer || ownerWorkspace ? { borderWidth: 1, borderColor: color.border, padding: space.lg, ...(conversation.unreadCount ? { borderLeftWidth: 2, borderLeftColor: color.accent } : {}) } : undefined}
            onPress={() => openConversation(conversation.id)}
          >
            <View style={styles.heading}>
              <View style={styles.titleGroup}>
                <T weight="semibold" style={styles.name}>
                  {counterpart.fullName}
                </T>
                <T style={styles.hotel}>{conversation.hotel.name}</T>
              {session.role === 'HOTEL_OWNER' && conversation.aiAwaitingOwner ? <T style={styles.hotel}>Cần Chủ khách sạn trả lời</T> : null}
              </View>
              {conversation.unreadCount ? (
                <View style={styles.badge}>
                  <T weight="semibold" style={styles.badgeText}>
                    {conversation.unreadCount > 99
                      ? "99+"
                      : conversation.unreadCount}
                  </T>
                </View>
              ) : null}
            </View>
            <View style={styles.previewRow}>
              <T
                numberOfLines={1}
                style={[
                  styles.preview,
                  conversation.unreadCount ? styles.unread : undefined,
                ]}
              >
                {conversation.lastMessage?.content ?? "Chưa có tin nhắn"}
              </T>
              <T style={styles.time}>
                {listTime(
                  conversation.lastMessage?.createdAt ?? conversation.updatedAt,
                )}
              </T>
            </View>
          </Card>
        );
      })}
      {conversations.hasNextPage ? (
        <Card onPress={() => void conversations.fetchNextPage()}>
          <T weight="semibold">
            {conversations.isFetchingNextPage
              ? "Đang tải thêm..."
              : "Xem thêm hội thoại"}
          </T>
        </Card>
      ) : null}
    </Frame>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleGroup: { flex: 1, gap: 2 },
  name: { fontSize: 16 },
  hotel: { color: colors.muted, fontSize: 12 },
  badge: {
    minWidth: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.primary,
    paddingHorizontal: 6,
  },
  badgeText: { color: colors.white, fontSize: 12 },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  preview: { flex: 1, color: colors.muted, fontSize: 13 },
  unread: { color: colors.ink },
  time: { color: colors.muted, fontSize: 11 },
});
