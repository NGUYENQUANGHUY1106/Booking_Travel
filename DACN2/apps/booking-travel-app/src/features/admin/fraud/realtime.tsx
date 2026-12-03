import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { io } from 'socket.io-client';
import { refreshApiSession, useTravelerStore } from '@/features/traveler/store';
import { resolveApiBaseUrl } from '@/services/api-client';
import { fraudKey } from './api';

export type FraudChange = {
  eventId: string; caseId: string; version: number; changeType: string;
  severity: string; status: string; occurredAt: string;
};
type RealtimeState = { connected: boolean; latest: FraudChange | null; reconnectCount: number; changeCount: number };
const FraudRealtimeContext = createContext<RealtimeState>({ connected: false, latest: null, reconnectCount: 0, changeCount: 0 });

export function useFraudRealtime() { return useContext(FraudRealtimeContext); }

export function FraudRealtimeProvider({ children }: PropsWithChildren) {
  const session = useTravelerStore((state) => state.session);
  const token = session?.mode === 'api' && session.role === 'ADMIN' ? session.accessToken : undefined;
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; }, [pathname]);
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [latest, setLatest] = useState<FraudChange | null>(null);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [changeCount, setChangeCount] = useState(0);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (!token) return;
    const configured = process.env.EXPO_PUBLIC_SOCKET_URL ?? 'http://localhost:3000';
    const url = resolveApiBaseUrl(configured).replace(/\/api\/?$/, '');
    const socket = io(`${url}/fraud`, { auth: { token }, transports: ['websocket'], reconnection: true });
    let refreshing = false;
    const refreshLists = (includeVisibleList: boolean) => {
      void queryClient.invalidateQueries({ predicate: (query) => {
        const key = query.queryKey;
        return key[0] === fraudKey[0] && key[1] === fraudKey[1] &&
          key[3] !== 'detail' && (includeVisibleList || key[3] !== 'list');
      } });
    };
    socket.on('connect', () => {
      setConnected(true);
      setReconnectCount((value) => value + 1);
      refreshLists(true);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', async (error: Error) => {
      setConnected(false);
      if (refreshing || !error.message.includes('access token')) return;
      refreshing = true;
      const refreshed = await refreshApiSession();
      refreshing = false;
      if (refreshed) { socket.auth = { token: refreshed }; socket.connect(); }
    });
    socket.on('fraud:changed', (event: FraudChange) => {
      if (!event || typeof event.eventId !== 'string' || typeof event.caseId !== 'string' || seen.current.has(event.eventId)) return;
      seen.current.add(event.eventId);
      if (seen.current.size > 200) seen.current.clear();
      setLatest(event);
      setChangeCount((value) => value + 1);
      refreshLists(pathRef.current !== '/admin/fraud');
    });
    return () => { socket.removeAllListeners(); socket.disconnect(); setConnected(false); };
  }, [token, queryClient]);

  return <FraudRealtimeContext.Provider value={{ connected, latest, reconnectCount, changeCount }}>{children}</FraudRealtimeContext.Provider>;
}
