import { color, radius, semantic, space, typography } from '@/theme';
import { router, usePathname } from 'expo-router';
import { useControlFocus } from '@/theme/control-focus';
import { useCallback, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/api-client';
import { ActivityIndicator } from '@/components/feedback';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { OwnerButton, OwnerScaffold } from "@/features/hotel-owner/components";
import { useTravelerStore } from "@/features/traveler/store";
import { colors } from "@/features/traveler/theme";
import {
  Card,
  EmptyState,
  T,
  TravelerScaffold,
  go,
} from "@/features/traveler/ui";
import {
  type ChatMessage,
  type AiDraft,
  conversationError,
  useConversation,
  useConversationMessages,
} from "./api";
import { type ReadReceipt, useConversationRealtime } from "./realtime";
import { ChatAttachmentComposer, ChatAttachmentMessage } from "./ChatAttachments";

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const messages = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => messages.set(message.id, message));
  return [...messages.values()].sort(
    (left, right) =>
      new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  );
}

function messageTime(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function OwnerConversationFrame({ title, children }: { title: string; children: ReactNode }) {
  return <OwnerScaffold title={title} style={styles.ownerContent}>
    <OwnerButton secondary label="Quay lại hộp thư" onPress={() => router.canGoBack() ? router.back() : router.replace('/hotel-owner/messages')} />
    {children}
  </OwnerScaffold>;
}

export function ConversationScreen({
  conversationId,
}: {
  conversationId?: string;
}) {
  const session = useTravelerStore((state) => state.session);
  const conversation = useConversation(conversationId);
  const history = useConversationMessages(conversationId);
  const queryClient = useQueryClient();
  const isOwner = session?.mode === 'api' && session.role === 'HOTEL_OWNER';
  const pathname = usePathname();
  const customer = pathname.startsWith('/user');
  const partner = pathname.startsWith('/hotel-owner');
  const Frame = partner ? OwnerConversationFrame : TravelerScaffold;
  const composerFocus = useControlFocus();
  const drafts = useQuery({
    queryKey: ['owner-ai-drafts', conversationId],
    queryFn: async () => (await apiClient.get<AiDraft[]>(`/owner/conversations/${conversationId}/ai-drafts`)).data,
    enabled: !!conversationId && isOwner,
  });
  const [ownerEdits, setOwnerEdits] = useState<Record<string, string>>({});
  const [sendingDraftId, setSendingDraftId] = useState<string | null>(null);
  const [draftError, setDraftError] = useState('');
  const [liveMessages, setLiveMessages] = useState<ChatMessage[]>([]);
  const [readReceipts, setReadReceipts] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  const receiveMessage = useCallback((message: ChatMessage) => {
    setLiveMessages((current) => mergeMessages(current, [message]));
  }, []);
  const receiveRead = useCallback((receipt: ReadReceipt) => {
    setReadReceipts((current) => ({
      ...current,
      [receipt.readerId]: receipt.readAt,
    }));
  }, []);
  const realtime = useConversationRealtime(
    conversationId,
    receiveMessage,
    receiveRead,
  );
  const messages = mergeMessages(
    history.data ?? [],
    liveMessages.filter((message) => message.conversationId === conversationId),
  );

  if (!conversationId) {
    return (
      <Frame editorial title="Cuộc trò chuyện" back>
        <EmptyState
          detail="Hãy mở hội thoại từ danh sách tin nhắn."
          title="Chưa chọn cuộc trò chuyện"
        />
      </Frame>
    );
  }
  if (conversation.isPending) {
    return (
      <Frame editorial title="Cuộc trò chuyện" back>
        <ActivityIndicator color={colors.primary} />
      </Frame>
    );
  }
  if (conversation.isError || !conversation.data) {
    return (
      <Frame editorial title="Cuộc trò chuyện" back>
        <EmptyState
          action="Thử lại"
          detail={conversationError(
            conversation.error,
            "Không thể tải cuộc trò chuyện.",
          )}
          onPress={() => void conversation.refetch()}
          title="Không mở được cuộc trò chuyện"
        />
      </Frame>
    );
  }

  const data = conversation.data;
  const currentUserId = session?.mode === "api" ? session.userId : undefined;
  const counterpart =
    currentUserId === data.ownerId ? data.user.fullName : data.owner.fullName;
  const displayedMessages = messages.map((message) => {
    const readerId =
      message.senderId === data.userId ? data.ownerId : data.userId;
    const receiptAt = readReceipts[readerId];
    if (
      message.readAt ||
      !receiptAt ||
      new Date(message.createdAt).getTime() > new Date(receiptAt).getTime()
    ) {
      return message;
    }
    return { ...message, readAt: receiptAt };
  });
  const submit = async () => {
    const sent = await realtime.send(draft);
    if (sent) setDraft("");
  };
  const sendDraft = async (item: AiDraft) => {
    const content = (ownerEdits[item.id] ?? item.answer ?? '').trim();
    if (!content || sendingDraftId) return;
    setSendingDraftId(item.id); setDraftError('');
    try {
      await apiClient.post(`/owner/ai-drafts/${item.id}/send`, { content });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-ai-drafts', conversationId] }),
        queryClient.invalidateQueries({ queryKey: ['conversation', conversationId] }),
        queryClient.invalidateQueries({ queryKey: ['conversations'] }),
      ]);
    } catch { setDraftError('Không gửi được câu trả lời. Kiểm tra nguồn khách sạn rồi thử lại.'); }
    finally { setSendingDraftId(null); }
  };
  const dismissDraft = async (item: AiDraft) => {
    if (sendingDraftId) return;
    setSendingDraftId(item.id); setDraftError('');
    try {
      await apiClient.post(`/owner/ai-drafts/${item.id}/dismiss`);
      await queryClient.invalidateQueries({ queryKey: ['owner-ai-drafts', conversationId] });
    } catch { setDraftError('Không bỏ được bản đề xuất.'); }
    finally { setSendingDraftId(null); }
  };
  const retryDraft = async (item: AiDraft) => {
    if (sendingDraftId) return;
    setSendingDraftId(item.id); setDraftError('');
    try {
      const result = (await apiClient.post<{ status: 'DRAFT' | 'HANDOFF'; reason?: string }>(`/owner/ai-drafts/${item.id}/retry`)).data;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-ai-drafts', conversationId] }),
        queryClient.invalidateQueries({ queryKey: ['conversation', conversationId] }),
      ]);
      if (result.status === 'DRAFT') setOwnerEdits((current) => { const next = { ...current }; delete next[item.id]; return next; });
      if (result.status === 'HANDOFF') setDraftError(result.reason ?? 'Câu hỏi này cần Chủ khách sạn trả lời trực tiếp.');
    } catch { setDraftError('Không thử lại được đề xuất. Kiểm tra trạng thái trợ lý và thử lại.'); }
    finally { setSendingDraftId(null); }
  };

  return (
    <Frame editorial title={`Trò chuyện với ${counterpart}`} back>
      <Card style={customer || partner ? styles.conversationHeader : undefined}>
        <T weight="semibold" style={customer && typography.body}>{data.hotel.name}</T>
        <T style={{ color: colors.muted }}>
          {realtime.connected
            ? "● Đang kết nối realtime"
            : "○ Đang kết nối lại"}
        </T>
      </Card>

      {data.aiAwaitingOwner ? <Card style={styles.aiNotice}><T accessibilityLiveRegion="polite" weight="semibold">{isOwner ? (drafts.data?.some((item) => item.status === 'PENDING') ? 'Có đề xuất chờ bạn duyệt' : 'Cần bạn tiếp nhận câu hỏi này') : 'Yêu cầu đã chuyển tới Chủ khách sạn'}</T><T style={{ color: colors.muted }}>{isOwner ? 'Trợ lý chỉ đề xuất thông tin từ hồ sơ đã duyệt. Câu hỏi ngoài phạm vi cần bạn trả lời trực tiếp.' : 'Chủ khách sạn sẽ kiểm tra và trả lời. Chưa có nhân viên nào trả lời câu hỏi này.'}</T></Card> : null}
      {isOwner && drafts.isLoading ? <ActivityIndicator accessibilityLabel="Đang tải đề xuất trả lời" color={color.ai} /> : null}
      {isOwner && drafts.isError ? <Card style={styles.aiNotice}><T accessibilityRole="alert">Không tải được đề xuất trả lời.</T><OwnerButton label="Thử lại" secondary onPress={() => void drafts.refetch()} /></Card> : null}
      {isOwner ? drafts.data?.map((item) => <Card key={item.id} style={styles.aiNotice}>
        <T weight="semibold">{item.status === 'PENDING' ? 'Đề xuất từ hồ sơ khách sạn' : 'Cần trả lời trực tiếp'}</T>
        <T>Khách hỏi: {item.sourceMessage.content}</T>
        {item.handoffReason ? <T style={{ color: colors.muted }}>{item.handoffReason}</T> : null}
        {item.sourceRefs?.length ? <T style={{ color: colors.muted }}>Nguồn: {item.sourceRefs.map((ref) => `${ref.sourceType} v${ref.version}`).join(', ')}</T> : null}
        {item.status === 'HANDOFF' ? <Pressable disabled={!!sendingDraftId} onPress={() => void retryDraft(item)}><T style={styles.hotelLink}>Thử lại đề xuất từ hồ sơ</T></Pressable> : null}
        <TextInput accessibilityLabel="Chỉnh câu trả lời cho khách" multiline maxLength={2000} value={ownerEdits[item.id] ?? item.answer ?? ''} onChangeText={(text) => setOwnerEdits((current) => ({ ...current, [item.id]: text }))} style={styles.input} placeholder="Nhập câu trả lời của bạn" />
        <Pressable disabled={!!sendingDraftId} onPress={() => void sendDraft(item)}><T weight="semibold" style={styles.hotelLink}>Gửi với tư cách Chủ khách sạn</T></Pressable>
        <Pressable disabled={!!sendingDraftId} onPress={() => void dismissDraft(item)}><T style={styles.hotelLink}>Bỏ đề xuất, tự trả lời bên dưới</T></Pressable>
      </Card>) : null}
      {draftError ? <T accessibilityRole="alert" style={styles.error}>{draftError}</T> : null}

      {history.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : history.isError ? (
        <EmptyState
          action="Thử lại"
          detail={conversationError(
            history.error,
            "Không thể tải lịch sử tin nhắn.",
          )}
          onPress={() => void history.refetch()}
          title="Lịch sử tin nhắn gặp lỗi"
        />
      ) : displayedMessages.length ? (
        <View style={styles.messages}>
          {displayedMessages.map((message) => {
            const mine = message.senderId === currentUserId;
            return (
              <View
                key={message.id}
                style={[
                  styles.messageRow,
                  mine ? styles.messageRowMine : styles.messageRowOther,
                ]}
              >
                <View
                  style={[
                    styles.bubble,
                    mine ? styles.bubbleMine : styles.bubbleOther,
                    customer && (mine ? styles.customerMine : styles.customerOther),
                  ]}
                >
                  {message.isAiGenerated ? (
                    <T weight="semibold" style={styles.sender}>Trợ lý AI · {data.hotel.name}</T>
                  ) : !mine ? (
                    <T weight="semibold" style={styles.sender}>
                      {message.sender.fullName}
                    </T>
                  ) : null}
                  {message.type && message.type !== "TEXT" ? <ChatAttachmentMessage message={message} /> : <T style={mine ? styles.mineText : undefined}>
                    {message.content}
                  </T>}
                  <T style={[styles.time, mine ? styles.mineTime : undefined]}>
                    {mine && message.readAt
                      ? "Đã đọc"
                      : messageTime(message.createdAt)}
                  </T>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Card>
          <T weight="semibold">Chưa có tin nhắn</T>
          <T style={{ color: colors.muted }}>
            Hãy gửi lời chào để bắt đầu cuộc trò chuyện.
          </T>
        </Card>
      )}

      {realtime.error ? <T style={styles.error}>{realtime.error}</T> : null}
      <ChatAttachmentComposer key={conversationId} conversationId={conversationId} disabled={!realtime.connected || realtime.sending} send={realtime.send} />
      <View style={styles.composer}>
        <TextInput
          accessibilityLabel="Nội dung tin nhắn"
          editable={!realtime.sending}
          maxLength={2000}
          multiline
          onChangeText={setDraft}
          placeholder="Nhập tin nhắn..."
          placeholderTextColor={colors.muted}
          onFocus={composerFocus.onFocus}
          onBlur={composerFocus.onBlur}
          style={[styles.input, customer && styles.customerInput, customer && composerFocus.ring]}
          value={draft}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            disabled: !realtime.connected || realtime.sending || !draft.trim(),
          }}
          disabled={!realtime.connected || realtime.sending || !draft.trim()}
          onPress={() => void submit()}
          style={({ pressed }) => [
            styles.sendButton,
            (!realtime.connected || realtime.sending || !draft.trim()) &&
              styles.sendDisabled,
            pressed && styles.sendPressed,
          ]}
        >
          <T weight="semibold" style={styles.sendText}>
            {realtime.sending ? "Đang gửi" : "Gửi"}
          </T>
        </Pressable>
      </View>
      {currentUserId === data.userId ? (
        <Pressable
          onPress={() => go("hotel-detail", { hotelId: data.hotelId })}
        >
          <T weight="semibold" style={styles.hotelLink}>
            Xem lại khách sạn
          </T>
        </Pressable>
      ) : null}
    </Frame>
  );
}

const styles = StyleSheet.create({
  aiNotice: { backgroundColor: semantic.ai.surface, borderWidth: 1, borderColor: color.border },
  ownerContent: { maxWidth: 800, alignSelf: "center" },
  conversationHeader: { borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceSubtle },
  customerMine: { borderBottomRightRadius: radius.sm },
  customerOther: { borderWidth: 1, borderColor: color.border, borderBottomLeftRadius: radius.sm },
  customerInput: { borderColor: color.borderControl, fontFamily: typography.family.regular, paddingHorizontal: space.md },
  messages: { gap: 10 },
  messageRow: { width: "100%", flexDirection: "row" },
  messageRowMine: { justifyContent: "flex-end" },
  messageRowOther: { justifyContent: "flex-start" },
  bubble: { maxWidth: "82%", borderRadius: 16, padding: 12, gap: 4 },
  bubbleMine: { backgroundColor: colors.primary },
  bubbleOther: { backgroundColor: colors.white },
  mineText: { color: colors.white },
  sender: { color: colors.primaryDark, fontSize: 12 },
  time: { color: colors.muted, fontSize: 11, textAlign: "right" },
  mineTime: { color: color.primarySoft },
  error: { color: colors.error, fontSize: 13 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    backgroundColor: colors.white,
    color: colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sendButton: {
    minWidth: 68,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
  },
  sendDisabled: { opacity: 0.45 },
  sendPressed: { opacity: 0.75 },
  sendText: { color: colors.white },
  hotelLink: { color: colors.primaryDark, textAlign: "center" },
});
