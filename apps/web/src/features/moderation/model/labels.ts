import type { RestrictionDuration, RestrictionType } from '@social-network/shared-permissions';
import type { ModerationContentType } from '@common/contracts';
import type { ContentOperation } from '../api/moderationApi';

export const DURATION_LABEL: Record<RestrictionDuration, string> = {
  '1h': '1 hour',
  '24h': '1 day',
  '7d': '1 week',
  '30d': '1 month',
  permanent: 'Until lifted',
};

export const RESTRICTION_LABEL: Record<RestrictionType, string> = {
  POST: 'Posting',
  COMMENT: 'Commenting',
  MESSAGE: 'Direct messages',
  REEL: 'Uploading reels',
  STORY: 'Posting stories',
  COMMUNITY_CREATE: 'Creating communities',
};

export const CONTENT_NOUN: Record<ModerationContentType, string> = {
  post: 'post',
  comment: 'comment',
  reel: 'reel',
};

export const OPERATION_VERB: Record<ContentOperation, string> = {
  hide: 'Hide',
  unhide: 'Unhide',
  delete: 'Remove',
  restore: 'Restore',
};

export const REASON_PRESETS = [
  'Spam or scam',
  'Harassment',
  'Hate speech',
  'Sexual content',
  'Violence or threats',
  'Misinformation',
] as const;
