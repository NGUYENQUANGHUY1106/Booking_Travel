import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ControlPressable } from '@/components/control';
import { HomeScreen } from '@/features/traveler/HomeScreen';
import { go } from '@/features/traveler/ui';
import { color, radius, shadow, space } from '@/theme';
import { useControlHover } from '@/theme/control-focus';

export default function CustomerHomeRoute() {
  const { left } = useSafeAreaInsets();
  const { hovered, hoverHandlers } = useControlHover();

  return (
    <View style={styles.screen}>
      <HomeScreen />
      <ControlPressable
        {...hoverHandlers}
        accessibilityLabel="Mở Booking Travel AI"
        onPress={() => go('travel-chat')}
        style={({ pressed }) => [
          styles.chatButton,
          { left: left + space.lg },
          hovered && styles.chatButtonHovered,
          pressed && styles.chatButtonPressed,
        ]}
      >
        <Svg width={28} height={28} viewBox="0 0 24 24" aria-hidden>
          <Path
            d="M12 6V3m-2 0h4M7 6h10a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-6l-5 3v-3a4 4 0 0 1-3-4v-5a4 4 0 0 1 4-4Z"
            fill="none"
            stroke={color.primaryForeground}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.75}
          />
          <Circle cx={9} cy={12.5} r={1.25} fill={color.primaryForeground} />
          <Circle cx={15} cy={12.5} r={1.25} fill={color.primaryForeground} />
        </Svg>
      </ControlPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  chatButton: {
    position: 'absolute',
    bottom: space.lg,
    zIndex: 1,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.round,
    backgroundColor: color.primary,
    ...shadow.overlay,
  },
  chatButtonHovered: { backgroundColor: color.primaryHover },
  chatButtonPressed: { backgroundColor: color.primaryPressed },
});
