import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { getBookingConfirmation } from './booking-confirmation-api';
import { bookingApiError } from './booking-quote-api';
import { dateLabel } from './data';
import { useTravelerStore } from './store';
import { color, radius, space } from '@/theme';
import { colors } from './theme';
import { BookingLine, BookingNotice, bookingStyles } from './booking-ui';
import { Button, Card, T, TravelerScaffold, go } from './ui';

export function LiveBookingConfirmationScreen() {
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const latest = useTravelerStore((state) => state.serverBooking);
  const bookingId = params.bookingId ?? latest?.id ?? '';
  const confirmation = useQuery({
    queryKey: ['booking-confirmation', bookingId],
    queryFn: () => getBookingConfirmation(bookingId),
    enabled: Boolean(bookingId),
    retry: false,
  });

  return (
    <TravelerScaffold editorial title="Mã QR nhận phòng" back>
      {!bookingId ? (
        <Card>
          <T accessibilityRole="alert">
            Thiếu mã booking. Vui lòng mở lại từ danh sách đặt phòng.
          </T>
          <Button label="Đặt phòng của tôi" onPress={() => go('my-bookings')} />
        </Card>
      ) : null}
      {confirmation.isLoading ? (
        <BookingNotice title="Đang tải mã QR nhận phòng" loading />
      ) : null}
      {confirmation.error ? (
        <Card>
          <T accessibilityRole="alert" style={{ color: colors.error }}>
            {bookingApiError(confirmation.error)}
          </T>
          <Button
            label="Thử lại"
            onPress={() => void confirmation.refetch()}
          />
        </Card>
      ) : null}
      {confirmation.data && !confirmation.isError ? (
        <>
          <Card style={{ ...bookingStyles.panel, alignItems: 'center' }}>
            <T weight="semibold" style={bookingStyles.heading}>
              Đặt phòng đã xác nhận
            </T>
            <T style={{ color: colors.muted }}>
              Mã đặt phòng: {confirmation.data.booking.code}
            </T>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={`Mã QR nhận phòng ${confirmation.data.booking.code}`}
              style={{
                backgroundColor: color.surface,
                borderRadius: radius.xl,
                padding: space.md,
                marginVertical: space.sm,
              }}
            >
              <QRCode
                value={confirmation.data.qr.value}
                size={210}
                quietZone={8}
              />
            </View>
            <T style={{ color: colors.muted, textAlign: 'center' }}>
              Trình mã này tại quầy khách sạn khi nhận phòng. Không chia sẻ mã
              công khai.
            </T>
          </Card>
          <Card style={bookingStyles.panel}>
            <T weight="display" style={bookingStyles.editorialTitle}>
              {confirmation.data.hotel.name}
            </T>
            {confirmation.data.hotel.address ? (
              <T style={{ color: colors.muted }}>
                {confirmation.data.hotel.address}
              </T>
            ) : null}
            <BookingLine
              label="Khách lưu trú"
              value={confirmation.data.guest.name}
            />
            <BookingLine
              label="Hạng phòng"
              value={`${confirmation.data.booking.roomName} · ${confirmation.data.booking.roomCount} phòng`}
            />
            <BookingLine
              label="Nhận phòng"
              value={`${dateLabel(confirmation.data.booking.checkIn)}${confirmation.data.hotel.checkInTime ? ` · từ ${confirmation.data.hotel.checkInTime}` : ''}`}
            />
            <BookingLine
              label="Trả phòng"
              value={`${dateLabel(confirmation.data.booking.checkOut)}${confirmation.data.hotel.checkOutTime ? ` · trước ${confirmation.data.hotel.checkOutTime}` : ''}`}
            />
            <BookingLine
              label="Trạng thái"
              value={
                confirmation.data.booking.status === 'CHECKED_IN'
                  ? 'Đã nhận phòng'
                  : 'Đã xác nhận'
              }
            />
          </Card>
          <Button
            label="Xem chi tiết booking"
            secondary
            onPress={() =>
              go('booking-detail', { bookingId: confirmation.data.booking.id })
            }
          />
        </>
      ) : null}
    </TravelerScaffold>
  );
}
