import mitt from 'mitt';
import type {
  PetAccessoryId,
  PetNotifyPayload,
  PetStuntKind,
  PetTaskPayload,
} from './types';

export type PetBusEvents = {
  'task:enqueue': PetTaskPayload;
  'task:celebrate': { text?: string };
  notify: PetNotifyPayload;
  poke: { source?: string };
  feed: { snack?: string };
  stunt: { kind: PetStuntKind };
  'accessory:change': { accessory: PetAccessoryId };
};

export const petBus = mitt<PetBusEvents>();

export function triggerPetTask(payload: PetTaskPayload = {}): void {
  petBus.emit('task:enqueue', payload);
}

export function triggerPetCelebrate(text?: string): void {
  petBus.emit('task:celebrate', { text });
}

export function triggerPetNotify(payload: PetNotifyPayload): void {
  petBus.emit('notify', payload);
}

export function pokePet(source = 'external'): void {
  petBus.emit('poke', { source });
}

export function feedPet(snack?: string): void {
  petBus.emit('feed', { snack });
}

export function triggerPetStunt(kind: PetStuntKind = 'backflip'): void {
  petBus.emit('stunt', { kind });
}

export function changePetAccessory(accessory: PetAccessoryId): void {
  petBus.emit('accessory:change', { accessory });
}
