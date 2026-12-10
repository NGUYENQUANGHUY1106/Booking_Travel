import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { focus } from './index';

const styles = StyleSheet.create({
  ring: {
    outlineColor: focus.ring,
    outlineStyle: 'solid',
    outlineWidth: focus.width,
    outlineOffset: focus.offset,
  },
});

export function useControlFocus() {
  const [focused, setFocused] = useState(false);
  return {
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    ring: focused && styles.ring,
  };
}

export function useControlHover() {
  const [hovered, setHovered] = useState(false);
  return {
    hovered,
    hoverHandlers: {
      onHoverIn: () => setHovered(true),
      onHoverOut: () => setHovered(false),
    },
  };
}
