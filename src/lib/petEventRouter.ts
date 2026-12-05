import {
  feedPet,
  triggerPetCelebrate,
  triggerPetNotify,
  triggerPetStunt,
  triggerPetTask,
} from '../features/pet-mover/petBus';
import { buildGamePetCues } from '../features/game-platform/gameMeta';
import type {
  JumpStyle,
  PetFileType,
  PetStuntKind,
} from '../features/pet-mover/types';
import type { ChannelPetCue, PetCueAction } from './channelMarket';
import type { NotificationItem } from './notifications';
import { isInQuietHours, type UserPreferences } from './preferences';

export type PetRoutableEventKind =
  | 'reminder'
  | 'subscription'
  | 'must_grab'
  | 'deal'
  | 'reset'
  | 'ai_news'
  | 'dynamic'
  | 'hotspot'
  | 'claim'
  | 'bookmark'
  | 'stash'
  | 'freezer'
  | 'note'
  | 'favorite'
  | 'game'
  | 'error'
  | 'system';

export interface PetRoutableEvent {
  id?: string;
  channelId: string;
  kind: PetRoutableEventKind;
  title: string;
  body?: string;
  targetTab?: string;
  notifIds?: string[];
  petCueOverride?: Partial<ChannelPetCue>;
}

export const CHANNEL_DEFAULT_PET_CUES: Record<string, ChannelPetCue> = {
  deals: { parcel: 'msg', entryStyle: 'pinball_bounce', action: 'notify' },
  reset: { parcel: 'json', entryStyle: 'drone_head', action: 'notify' },
  relays: { parcel: 'json', entryStyle: 'parachute', action: 'notify' },
  trending: { parcel: 'json', entryStyle: 'parachute', action: 'haul' },
  rankings: { parcel: 'json', entryStyle: 'parachute', action: 'haul' },
  reminders: { parcel: 'msg', entryStyle: 'left_wall_super_bounce', action: 'notify' },
  subscriptions: { parcel: 'msg', entryStyle: 'left_wall_super_bounce', action: 'notify' },
  ai_news: { parcel: 'json', entryStyle: 'parachute', action: 'notify' },
  claims: { parcel: 'default', entryStyle: 'hover_drop', action: 'celebrate' },
  bookmarks: { parcel: 'html', entryStyle: 'leap_right', action: 'haul' },
  'tab-stash': { parcel: 'html', entryStyle: 'leap_right', action: 'haul' },
  'tab-freezer': { parcel: 'default', entryStyle: 'leaf_sway', action: 'notify' },
  'ip-check': { parcel: 'default', entryStyle: 'leaf_sway', action: 'notify' },
  'qr-shortlink': { parcel: 'default', entryStyle: 'leaf_sway', action: 'notify' },
  'totp-calc': { parcel: 'default', entryStyle: 'leaf_sway', action: 'notify' },
  notes: { parcel: 'md', entryStyle: 'leap_right', action: 'feed' },
  saved: { parcel: 'default', entryStyle: 'leap_right', action: 'feed' },
  ...buildGamePetCues(),
  error: { parcel: 'msg', entryStyle: 'leap_right', action: 'notify' },
};

const EVENT_PRIORITY: Record<PetRoutableEventKind, number> = {
  reminder: 100,
  subscription: 95,
  must_grab: 90,
  reset: 85,
  error: 80,
  deal: 75,
  ai_news: 70,
  dynamic: 70,
  hotspot: 65,
  claim: 60,
  bookmark: 40,
  stash: 40,
  freezer: 35,
  favorite: 30,
  note: 30,
  game: 25,
  system: 15,
};

const IMPORTANT_KINDS = new Set<PetRoutableEventKind>([
  'reminder',
  'subscription',
  'must_grab',
  'deal',
  'reset',
  'ai_news',
  'claim',
  'error',
]);

export type CoalescedPetDecision =
  | { kind: 'sleep' }
  | {
      kind: 'cue';
      action: PetCueAction;
      fileType: PetFileType;
      jumpStyle: JumpStyle;
      stuntKind?: PetStuntKind;
      title: string;
      body?: string;
      targetTab?: string;
      notifIds?: string[];
    };

export function coalesceEventsForPet(
  events: PetRoutableEvent[],
  prefs: UserPreferences,
  enabledChannelIds: Set<string>,
  now: Date = new Date()
): CoalescedPetDecision | null {
  if (!events || events.length === 0) return null;

  if (isInQuietHours(prefs.notifications.quietHours, now)) {
    return { kind: 'sleep' };
  }

  const level = prefs.pet.activityLevel;
  if (level === 'quiet') {
    return null;
  }

  const eligible = events.filter((ev) => {
    const isSystemOrUserTrigger =
      ev.kind === 'reminder' ||
      ev.kind === 'claim' ||
      ev.kind === 'error' ||
      ev.kind === 'system';

    if (!isSystemOrUserTrigger && enabledChannelIds.size > 0 && !enabledChannelIds.has(ev.channelId)) {
      return false;
    }

    const rule = prefs.notifications.perChannelRules[ev.channelId];
    if (rule && !rule.petCue && ev.kind !== 'error' && ev.kind !== 'claim') {
      return false;
    }

    if (level === 'important' && !IMPORTANT_KINDS.has(ev.kind)) {
      return false;
    }

    return true;
  });

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => EVENT_PRIORITY[b.kind] - EVENT_PRIORITY[a.kind]);
  const primary = eligible[0];
  const baseCue =
    CHANNEL_DEFAULT_PET_CUES[primary.channelId] ??
    CHANNEL_DEFAULT_PET_CUES[primary.kind] ?? {
      parcel: 'json' as PetFileType,
      entryStyle: 'parachute' as JumpStyle,
      action: 'notify' as PetCueAction,
    };

  const cue: ChannelPetCue = {
    parcel: primary.petCueOverride?.parcel ?? baseCue.parcel,
    entryStyle: primary.petCueOverride?.entryStyle ?? baseCue.entryStyle,
    action: primary.petCueOverride?.action ?? baseCue.action,
  };

  const notifIds = eligible.flatMap((e) => e.notifIds ?? (e.id ? [e.id] : []));
  const title =
    eligible.length === 1
      ? primary.title
      : `${primary.title} (+${eligible.length - 1})`;
  const body =
    eligible.length === 1
      ? primary.body
      : primary.body || `共 ${eligible.length} 条新动态，点击查看详情`;

  return {
    kind: 'cue',
    action: cue.action,
    fileType: cue.parcel,
    jumpStyle: cue.entryStyle,
    stuntKind: primary.kind === 'claim' || primary.kind === 'game' ? 'backflip' : 'jelly',
    title,
    body,
    targetTab: primary.targetTab ?? primary.channelId,
    notifIds: notifIds.length > 0 ? Array.from(new Set(notifIds)) : undefined,
  };
}

export function dispatchCoalescedPetCue(decision: CoalescedPetDecision | null): void {
  if (!decision || decision.kind === 'sleep') {
    return;
  }

  if (decision.action === 'celebrate') {
    triggerPetCelebrate(decision.title);
    if (decision.stuntKind) {
      triggerPetStunt(decision.stuntKind);
    }
    return;
  }

  if (decision.action === 'feed') {
    feedPet(decision.title);
    return;
  }

  if (decision.action === 'haul') {
    triggerPetTask({
      label: decision.title,
      fileType: decision.fileType,
      trips: 1,
      jumpStyle: decision.jumpStyle,
    });
    return;
  }

  triggerPetNotify({
    id: decision.notifIds?.[0],
    title: decision.title,
    body: decision.body,
    fileType: decision.fileType,
    jumpStyle: decision.jumpStyle,
    triggerHaul: true,
    targetTab: decision.targetTab,
    notifIds: decision.notifIds,
  });
}

export function mapNotificationToPetEvent(item: NotificationItem): PetRoutableEvent {
  let kind: PetRoutableEventKind = 'system';
  if (
    item.kind === 'reminder' ||
    item.kind === 'subscription' ||
    item.kind === 'must_grab' ||
    item.kind === 'deal' ||
    item.kind === 'reset' ||
    item.kind === 'ai_news' ||
    item.kind === 'dynamic' ||
    item.kind === 'hotspot' ||
    item.kind === 'claim'
  ) {
    kind = item.kind;
  }
  return {
    id: item.id,
    channelId: item.channelId,
    kind,
    title: item.title,
    body: item.body,
    targetTab: item.targetTab ?? item.channelId,
    notifIds: [item.id],
  };
}
