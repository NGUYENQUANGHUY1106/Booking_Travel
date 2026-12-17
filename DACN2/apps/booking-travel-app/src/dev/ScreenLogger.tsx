import { useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { screenSource } from "./screen-source";

export function ScreenLogger({ live }: { live: boolean }) {
  const pathname = usePathname();
  const hasBooking = Boolean(useGlobalSearchParams().bookingId);
  const previous = useRef<string | undefined>(undefined);

  useEffect(() => {
    const line = screenSource(pathname, live, hasBooking);
    if (line && line !== previous.current) console.log(line);
    previous.current = line;
  }, [pathname, live, hasBooking]);

  return null;
}
