import React from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import type { AdminNotification } from '../../lib/adminApi';
import { EmptyState, formatDateTime } from './shared';

export type RealtimeState = 'connecting' | 'connected' | 'disconnected' | 'error';

export function NotificationsView({
  notifications,
  realtimeState,
  toastEnabled,
  soundEnabled,
  onToggleToast,
  onToggleSound,
  onMarkAllRead,
  onOpenNotification,
  onReconnect,
}: {
  notifications: AdminNotification[];
  realtimeState: RealtimeState;
  toastEnabled: boolean;
  soundEnabled: boolean;
  onToggleToast: (val: boolean) => void;
  onToggleSound: (val: boolean) => void;
  onMarkAllRead: () => void;
  onOpenNotification: (n: AdminNotification) => void;
  onReconnect: () => void;
}) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  const statusMeta =
    realtimeState === 'connected'
      ? { label: 'Live updates active', dot: '#16A34A', text: '#166534' }
      : realtimeState === 'connecting'
        ? { label: 'Connecting to live stream...', dot: '#D97706', text: '#92400E' }
        : realtimeState === 'error'
          ? { label: 'Live stream error (polling fallback active)', dot: '#DC2626', text: '#991B1B' }
          : { label: 'Disconnected (polling fallback active)', dot: '#71717A', text: '#52525B' };

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div>
          <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
            Notifications
          </h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
            Realtime alerts for new Cash on Delivery orders and status transitions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            onClick={onReconnect}
            className="inline-flex h-[36px] items-center gap-[6px] rounded-[8px] border border-[#E4E4E7] bg-white px-[12px] text-[12px] font-medium text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
          >
            <RefreshCw className="h-[13px] w-[13px]" />
            <span>Reconnect</span>
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={onMarkAllRead}
            className="inline-flex h-[36px] items-center gap-[6px] rounded-[8px] border border-[#E4E4E7] bg-white px-[12px] text-[12px] font-medium text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5] disabled:opacity-50"
          >
            <CheckCheck className="h-[14px] w-[14px]" />
            <span>Mark all read</span>
          </button>
        </div>
      </div>

      {/* Live Realtime connection bar + Preferences */}
      <div className="flex flex-wrap items-center justify-between gap-[16px] rounded-[10px] border border-[#E4E4E7] bg-white px-[18px] py-[14px]">
        <div className="flex items-center gap-[8px] text-[13px] font-medium" style={{ color: statusMeta.text }}>
          <span
            className="inline-block h-[8px] w-[8px] rounded-full"
            style={{ backgroundColor: statusMeta.dot }}
          />
          <span>{statusMeta.label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-[18px] text-[13px] text-[#3F3F46]">
          <label className="inline-flex cursor-pointer items-center gap-[7px]">
            <input
              type="checkbox"
              checked={toastEnabled}
              onChange={(e) => onToggleToast(e.target.checked)}
              className="h-[15px] w-[15px] accent-[#0E4749]"
            />
            <span>Toast popups</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-[7px]">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => onToggleSound(e.target.checked)}
              className="h-[15px] w-[15px] accent-[#0E4749]"
            />
            <span>Subtle sound alert</span>
          </label>
        </div>
      </div>

      {/* Notifications feed */}
      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-[18px] w-[18px]" />}
            title="No notifications yet"
            description="New order events and status updates captured during your active session will appear here."
          />
        ) : (
          <div className="divide-y divide-[#ECECEF]">
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onOpenNotification(n)}
                className={`flex w-full items-start justify-between gap-[14px] border-0 px-[20px] py-[14px] text-left cursor-pointer transition-colors ${
                  n.read ? 'bg-white hover:bg-[#FAFAFB]' : 'bg-[#F0F7F7]/65 hover:bg-[#F0F7F7]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-[8px]">
                    <span className="text-[13px] font-semibold text-[#18181B]">{n.title}</span>
                    {!n.read && (
                      <span className="rounded-[4px] bg-[#0E4749] px-[6px] py-[1px] text-[10px] font-semibold uppercase text-white">
                        New
                      </span>
                    )}
                  </div>
                  <div className="mt-[2px] text-[13px] text-[#52525B]">{n.message}</div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#71717A]">
                  {formatDateTime(n.createdAt)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
