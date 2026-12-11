import { create } from 'zustand';
import type { ModerationContentType } from '@common/contracts';
import type { ContentOperation } from '../api/moderationApi';

export type ModerationTarget =
  | {
      kind: 'content';
      type: ModerationContentType;
      id: string;
      operation: ContentOperation;
    }
  | {
      kind: 'restrict';
      userId: string;
      username: string | null;
    }
  | {
      kind: 'ban';
      userId: string;
      username: string | null;
    };

interface ModerationDialogState {
  target: ModerationTarget | null;
  open: (target: ModerationTarget) => void;
  close: () => void;
}

export const useModerationDialogStore = create<ModerationDialogState>((set) => ({
  target: null,
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}));
