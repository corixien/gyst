import { browser } from 'wxt/browser';

// Native messaging host of the companion (companion/, Linux and Windows). Without it nothing is free and the lock never shows.
export const COMPANION = 'gyst_companion';

export interface FreeWindow {
  day: number; // 0 = Monday ... 6 = Sunday
  from: string; // "HH:MM" local time
  to: string; // "HH:MM" local time, may be earlier than from (wraps midnight)
}

export interface CompanionReply {
  free?: boolean;
  ok?: boolean;
  config?: { free_windows: FreeWindow[]; grant_until: number; settings_until: number }; // unix seconds, 0 = none
}

// Resolves null when the companion is missing, not running or answers with an error.
// Firefox for Android has no sendNativeMessage for add-ons: then there is no companion, and nothing may throw here,
// or the block redirect in the background is never reached.
export const askCompanion = (message: Record<string, unknown>): Promise<CompanionReply | null> => {
  if (typeof browser.runtime.sendNativeMessage !== 'function') return Promise.resolve(null);
  try {
    return browser.runtime.sendNativeMessage(COMPANION, message).then(
      (reply: CompanionReply & { error?: string }) => (reply && !reply.error ? reply : null),
      () => null,
    );
  } catch {
    return Promise.resolve(null);
  }
};
