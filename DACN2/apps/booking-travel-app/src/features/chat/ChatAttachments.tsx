import { useRef, useState } from "react";
import { Image, Linking, Platform, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { FileSystemUploadType, uploadAsync } from "expo-file-system/legacy";
import * as Location from "expo-location";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/services/api-client";
import { bookingStatusLabel } from "@/features/traveler/booking-history";
import { dateLabel } from "@/features/traveler/data";
import { colors } from "@/features/traveler/theme";
import { Button, Card, T } from "@/features/traveler/ui";
import {
  conversationError,
  type AttachmentInput,
  type BookingCard,
  type ChatLocation,
  type ChatMessage,
} from "./api";

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
const attachmentsPath = (id: string) => `/conversations/${id}/attachments`;

async function pickMedia(id: string, image: boolean) {
  const result = await DocumentPicker.getDocumentAsync({
    type: image ? IMAGES : "application/pdf",
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  const extension = asset.name.split(".").pop()?.toLowerCase() ?? "";
  const types: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    pdf: "application/pdf",
  };
  const mimeType = types[extension];
  if (
    !mimeType ||
    (image ? !IMAGES.includes(mimeType) : mimeType !== "application/pdf")
  )
    throw new Error(
      image ? "Hãy chọn ảnh JPG, PNG hoặc WebP." : "Hãy chọn tệp PDF.",
    );
  const sizeBytes =
    asset.size ??
    (Platform.OS === "web" ? asset.file?.size : new File(asset.uri).size);
  if (!sizeBytes || sizeBytes < 12 || sizeBytes > MAX_BYTES)
    throw new Error("Dung lượng tệp phải hợp lệ và tối đa 10 MB.");
  const path = attachmentsPath(id);
  const { data: reservation } = await apiClient.post<{
    mediaId: string;
    uploadUrl: string;
  }>(path, {
    fileName: asset.name.slice(0, 120),
    mimeType,
    sizeBytes,
  });
  const headers = { "Content-Type": mimeType };
  if (Platform.OS === "web") {
    if (!asset.file) throw new Error("Không đọc được tệp đã chọn.");
    const response = await fetch(reservation.uploadUrl, {
      method: "PUT",
      headers,
      body: asset.file,
    });
    if (!response.ok) throw new Error("Không tải được tệp lên kho lưu trữ.");
  } else {
    const response = await uploadAsync(reservation.uploadUrl, asset.uri, {
      httpMethod: "PUT",
      headers,
      uploadType: FileSystemUploadType.BINARY_CONTENT,
    });
    if (response.status < 200 || response.status >= 300)
      throw new Error("Không tải được tệp lên kho lưu trữ.");
  }
  await apiClient.post(`${path}/${reservation.mediaId}/finalize`);
  return reservation.mediaId;
}

function BookingDetails({ booking }: { booking: BookingCard }) {
  return (
    <>
      <T weight="semibold">Đặt phòng {booking.code}</T>
      <T>
        {booking.hotelNameSnapshot} · {booking.roomNameSnapshot}
      </T>
      <T>
        {dateLabel(booking.checkIn)} – {dateLabel(booking.checkOut)}
      </T>
      <T>{bookingStatusLabel(booking.status)}</T>
    </>
  );
}

export function ChatAttachmentComposer({
  conversationId,
  disabled,
  send,
}: {
  conversationId: string;
  disabled: boolean;
  send: (input: AttachmentInput) => Promise<ChatMessage | undefined>;
}) {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  const [location, setLocation] = useState<ChatLocation>();
  const [showBookings, setShowBookings] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<string>();
  const bookings = useQuery({
    queryKey: ["conversation", conversationId, "booking-cards"],
    queryFn: async () =>
      (
        await apiClient.get<BookingCard[]>(
          `/conversations/${conversationId}/booking-cards`,
        )
      ).data,
    enabled: showBookings,
    gcTime: 0,
  });
  async function run(action: () => Promise<void>) {
    if (inFlight.current || disabled) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(
        conversationError(
          err,
          err instanceof Error
            ? err.message
            : "Không xử lý được nội dung đính kèm.",
        ),
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function sendMedia(id: string) {
    setPendingMedia(id);
    if (await send({ kind: "MEDIA", id })) setPendingMedia(undefined);
  }
  const select = (image: boolean) =>
    run(async () => {
      const id = await pickMedia(conversationId, image);
      if (id) await sendMedia(id);
    });
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        <Button
          compact
          secondary
          label="Ảnh"
          disabled={disabled || busy || Boolean(pendingMedia)}
          onPress={() => void select(true)}
        />
        <Button
          compact
          secondary
          label="Tệp PDF"
          disabled={disabled || busy || Boolean(pendingMedia)}
          onPress={() => void select(false)}
        />
        <Button
          compact
          secondary
          label="Vị trí"
          disabled={disabled || busy}
          onPress={() =>
            void run(async () => {
              const permission =
                await Location.requestForegroundPermissionsAsync();
              if (!permission.granted)
                throw new Error("Hãy bật quyền vị trí để chia sẻ.");
              const { coords } = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Balanced,
              });
              setLocation({
                latitude: Number(coords.latitude.toFixed(5)),
                longitude: Number(coords.longitude.toFixed(5)),
              });
            })
          }
        />
        <Button
          compact
          secondary
          label={showBookings ? "Ẩn đặt phòng" : "Thẻ đặt phòng"}
          disabled={disabled || busy}
          onPress={() => setShowBookings(!showBookings)}
        />
      </View>
      {busy ? <T>Đang xử lý nội dung đính kèm…</T> : null}
      {error ? (
        <T accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </T>
      ) : null}
      {pendingMedia ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          <Button
            compact
            secondary
            disabled={disabled || busy}
            label="Gửi lại tệp"
            onPress={() => void run(() => sendMedia(pendingMedia))}
          />
          <Button
            compact
            secondary
            disabled={busy}
            label="Bỏ tệp"
            onPress={() => setPendingMedia(undefined)}
          />
        </View>
      ) : null}
      {location ? (
        <Card>
          <T>Chia sẻ vị trí hiện tại với người trong cuộc trò chuyện?</T>
          <T>
            {location.latitude}, {location.longitude}
          </T>
          <Button
            compact
            disabled={disabled || busy}
            label="Gửi vị trí"
            onPress={() =>
              void run(async () => {
                if (await send({ kind: "LOCATION", ...location }))
                  setLocation(undefined);
              })
            }
          />
          <Button
            compact
            secondary
            disabled={busy}
            label="Hủy chia sẻ"
            onPress={() => setLocation(undefined)}
          />
        </Card>
      ) : null}
      {showBookings ? (
        <Card>
          {bookings.isPending ? <T>Đang tải đặt phòng…</T> : null}
          {bookings.isError ? (
            <Button
              compact
              secondary
              label="Thử tải lại đặt phòng"
              onPress={() => void bookings.refetch()}
            />
          ) : null}
          {bookings.data?.length === 0 ? (
            <T>Chưa có đặt phòng cho cuộc trò chuyện này.</T>
          ) : null}
          {bookings.data?.map((item) => (
            <View key={item.id} style={{ gap: 4, marginBottom: 8 }}>
              <BookingDetails booking={item} />
              <Button
                compact
                secondary
                disabled={disabled || busy}
                label={`Gửi thẻ ${item.code}`}
                onPress={() =>
                  void run(async () => {
                    if (await send({ kind: "BOOKING_CARD", id: item.id }))
                      setShowBookings(false);
                  })
                }
              />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

export function ChatAttachmentMessage({ message }: { message: ChatMessage }) {
  const [preview, setPreview] = useState<string>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function openMedia() {
    const media = message.attachment;
    if (!media) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await apiClient.get<{ accessUrl: string }>(
        `${attachmentsPath(message.conversationId)}/${media.id}/access`,
      );
      if (message.type === "IMAGE") setPreview(data.accessUrl);
      else await Linking.openURL(data.accessUrl);
    } catch (err) {
      setError(conversationError(err, "Không mở được tệp."));
    } finally {
      setLoading(false);
    }
  }
  return (
    <View
      style={{
        borderRadius: 10,
        backgroundColor: colors.white,
        padding: 9,
        gap: 5,
      }}
    >
      {message.type === "BOOKING_CARD" &&
      message.payload &&
      "code" in message.payload ? (
        <BookingDetails booking={message.payload} />
      ) : null}
      {message.type === "LOCATION" &&
      message.payload &&
      "latitude" in message.payload
        ? (() => {
            const { latitude, longitude } = message.payload;
            return (
              <>
                <T>
                  {latitude}, {longitude}
                </T>
                <Button
                  compact
                  secondary
                  label="Mở bản đồ"
                  onPress={() => {
                    void Linking.openURL(
                      `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`,
                    ).catch(() => setError("Không mở được bản đồ."));
                  }}
                />
              </>
            );
          })()
        : null}
      {message.attachment ? (
        <>
          <T>{message.attachment.fileName}</T>
          {preview ? (
            <Image
              source={{ uri: preview }}
              resizeMode="contain"
              style={{ width: 180, maxWidth: "100%", height: 150 }}
              onError={() => {
                setPreview(undefined);
                setError("Không tải được ảnh. Hãy mở lại.");
              }}
            />
          ) : null}
          <Button
            compact
            secondary
            disabled={loading}
            label={message.type === "IMAGE" ? "Xem ảnh" : "Mở tệp PDF"}
            onPress={() => void openMedia()}
          />
        </>
      ) : null}
      {error ? (
        <T accessibilityRole="alert" style={{ color: colors.error }}>
          {error}
        </T>
      ) : null}
    </View>
  );
}
