import apiClient from '@/lib/api-client';

/**
 * Browser push (Web Push) for the signed-in user: the browser subscribes with
 * the server's VAPID key and the subscription is stored on the server, which
 * then pushes new notifications even when no OptiForge tab is open.
 */

export interface PushConfig {
  pushEnabled: boolean;
  publicKey: string | null;
  subscriptions: number;
  smsEnabled: boolean;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padded = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function supported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
}

export const PushSubscriptionService = {
  async config(): Promise<PushConfig> {
    return (await apiClient.get<PushConfig>('/notifications/push/config')).data;
  },

  /** Subscribes this browser; returns false when the browser or the server can't do push. */
  async subscribe(): Promise<boolean> {
    if (!supported()) return false;
    const cfg = await this.config();
    if (!cfg.pushEnabled || !cfg.publicKey) return false;
    const registration = await navigator.serviceWorker.ready;
    const sub =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToUint8Array(cfg.publicKey) as BufferSource,
      }));
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
    await apiClient.post('/notifications/push/subscriptions', {
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    });
    return true;
  },

  /** Removes this browser's subscription here and on the server. */
  async unsubscribe(): Promise<void> {
    if (!supported()) return;
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.getSubscription();
    if (!sub) return;
    await apiClient.delete('/notifications/push/subscriptions', { data: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe();
  },
};
