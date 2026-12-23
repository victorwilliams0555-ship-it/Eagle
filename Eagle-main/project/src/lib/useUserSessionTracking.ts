import { useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

const SESSION_KEY = 'eagle-fcu-dashboard-session';
const HEARTBEAT_MS = 60_000;

function currentSessionId(): string {
  const existing = window.sessionStorage.getItem(SESSION_KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  window.sessionStorage.setItem(SESSION_KEY, id);
  return id;
}

async function sendActivityCall(fn: 'start_user_session' | 'touch_user_session' | 'record_user_activity', args: Record<string, unknown>) {
  const { error } = await supabase.rpc(fn, args);
  if (error) console.warn(`Activity tracking failed: ${error.message}`);
}

export function useUserSessionTracking(enabled: boolean, tabLabel: string) {
  const startup = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const sessionId = currentSessionId();
    startup.current = sendActivityCall('start_user_session', {
      p_session_id: sessionId,
      p_user_agent: navigator.userAgent,
    });
    const timer = window.setInterval(() => {
      void sendActivityCall('touch_user_session', { p_session_id: sessionId });
    }, HEARTBEAT_MS);
    return () => window.clearInterval(timer);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !startup.current) return;
    const sessionId = currentSessionId();
    void startup.current.then(() =>
      sendActivityCall('record_user_activity', {
        p_session_id: sessionId,
        p_kind: 'tab_viewed',
        p_description: `Opened ${tabLabel}`,
      }),
    );
  }, [enabled, tabLabel]);
}

export async function recordSignOut(): Promise<void> {
  const sessionId = window.sessionStorage.getItem(SESSION_KEY);
  if (!sessionId) return;
  await sendActivityCall('record_user_activity', {
    p_session_id: sessionId,
    p_kind: 'signed_out',
    p_description: 'Signed out',
  });
  window.sessionStorage.removeItem(SESSION_KEY);
}
