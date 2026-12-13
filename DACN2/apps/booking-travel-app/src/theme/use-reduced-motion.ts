import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

const preference = '(prefers-reduced-motion: reduce)';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia(preference).matches,
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      const query = window.matchMedia(preference);
      const change = () => setReduced(query.matches);
      change();
      query.addEventListener('change', change);
      return () => query.removeEventListener('change', change);
    }

    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => { if (active) setReduced(value); })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}
