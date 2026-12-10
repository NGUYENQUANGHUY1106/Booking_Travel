import { color, interaction, radius, shadow, space, typography } from '@/theme';
import { router } from 'expo-router';
import { ControlPressable } from '@/components/control';
import { Image, StyleSheet, Text, View } from 'react-native';

import { hotel } from '../mocks';
import { ownerScreenHref } from '../navigation';
import { ownerColors } from '../styles/tokens';

export function HotelCard({ pressable = true }: { pressable?: boolean }) {
  const content = (
    <>
      <View style={styles.imageFrame}>
        <Image
          resizeMode="cover"
          source={require('../assets/hotel-coastal.png')}
          style={styles.image}
        />
      </View>
      <View style={styles.body}>
        <Text style={styles.name}>{hotel.name}</Text>
        <Text style={styles.muted}>{hotel.address}</Text>
        <Text style={styles.rating}>★ {hotel.rating}</Text>
        <Text style={styles.price}>{hotel.price}</Text>
        <Text style={styles.promo}>Ưu đãi 12% · Miễn phí hủy theo điều kiện</Text>
      </View>
    </>
  );

  if (!pressable) return <View style={styles.card}>{content}</View>;

  return (
    <ControlPressable
      accessibilityRole="button"
      onPress={() => router.push(ownerScreenHref('hotel-detail'))}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {content}
    </ControlPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
    borderRadius: radius.xl,
    backgroundColor: color.surface,
    ...shadow.raised,
  },
  pressed: { opacity: interaction.pressedOpacity },
  imageFrame: { width: '100%', aspectRatio: 340 / 228, overflow: 'hidden', borderRadius: radius.lg },
  image: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: undefined, height: undefined },
  body: { padding: space.lg, gap: space.sm },
  name: { color: ownerColors.text, fontSize: 18, fontFamily: typography.family.bold, lineHeight: 24 },
  muted: { color: ownerColors.muted, fontSize: 14, lineHeight: 19 },
  rating: { color: color.secondary, fontSize: 14, fontFamily: typography.family.bold, lineHeight: 19 },
  price: { color: ownerColors.primaryDark, fontSize: 19, fontFamily: typography.family.bold, lineHeight: 24 },
  promo: { color: color.warning, fontSize: 12, lineHeight: 17 },
});

