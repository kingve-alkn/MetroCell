import { SaveSlotSummary, SaveState } from './types';

const SLOT_KEYS = {
  auto: 'metrocell_save_auto',
  slot1: 'metrocell_save_slot_1',
  slot2: 'metrocell_save_slot_2',
  slot3: 'metrocell_save_slot_3',
} as const;

const LEGACY_SLOT_KEYS: Record<keyof typeof SLOT_KEYS, string> = {
  auto: 'besirail_save_auto',
  slot1: 'besirail_save_slot_1',
  slot2: 'besirail_save_slot_2',
  slot3: 'besirail_save_slot_3',
};

export type SaveSlotId = keyof typeof SLOT_KEYS;

export const SAVE_SLOT_LABELS: Record<SaveSlotId, string> = {
  auto: 'Latest Auto-Save',
  slot1: 'Save Slot 1',
  slot2: 'Save Slot 2',
  slot3: 'Save Slot 3',
};

export function saveGameToSlot(slotId: SaveSlotId, state: SaveState): boolean {
  try {
    const payload: SaveState = {
      ...state,
      savedAt: Date.now(),
    };
    localStorage.setItem(SLOT_KEYS[slotId], JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromSlot(slotId: SaveSlotId): SaveState | null {
  try {
    const raw =
      localStorage.getItem(SLOT_KEYS[slotId]) ?? localStorage.getItem(LEGACY_SLOT_KEYS[slotId]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveState;
    if (!parsed || typeof parsed !== 'object' || !parsed.player || !parsed.era) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: SaveSlotId): void {
  try {
    localStorage.removeItem(SLOT_KEYS[slotId]);
  } catch {
    // ignore storage errors
  }
}

export function getLatestAvailableSave(): { slotId: SaveSlotId; state: SaveState } | null {
  const slots: SaveSlotId[] = ['auto', 'slot1', 'slot2', 'slot3'];
  let best: { slotId: SaveSlotId; state: SaveState } | null = null;
  for (const slotId of slots) {
    const state = loadGameFromSlot(slotId);
    if (state && (!best || state.savedAt > best.state.savedAt)) {
      best = { slotId, state };
    }
  }
  return best;
}

export function listSaveSlotSummaries(): SaveSlotSummary[] {
  const slots: SaveSlotId[] = ['auto', 'slot1', 'slot2', 'slot3'];
  return slots.map((slotId) => {
    const data = loadGameFromSlot(slotId);
    if (!data) {
      return {
        slotId,
        label: SAVE_SLOT_LABELS[slotId],
        exists: false,
      };
    }
    return {
      slotId,
      label: SAVE_SLOT_LABELS[slotId],
      exists: true,
      savedAt: data.savedAt,
      era: data.era,
      day: data.day,
      distanceKm: data.distanceKm,
      crewCount: data.crew.length,
      sandboxMode: Boolean(data.sandboxMode),
    };
  });
}
