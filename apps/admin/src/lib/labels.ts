import type {
  RestrictionDuration,
  RestrictionType,
  RoleOrUser,
} from '@social-network/shared-permissions';
import { tr } from '@/i18n';

export const ROLE_LABEL: Record<RoleOrUser | 'community_moderator', string> = {
  user: tr('User'),
  investor: tr('Investor'),
  junior_moderator: tr('Junior moderator'),
  moderator: tr('Moderator'),
  security: tr('Security specialist'),
  admin: tr('Administrator'),
  owner: tr('Owner'),
  community_moderator: tr('Community moderator'),
};

export const RESTRICTION_LABEL: Record<RestrictionType, string> = {
  POST: tr('Posts'),
  COMMENT: tr('Comments'),
  MESSAGE: tr('Direct messages'),
  REEL: tr('Reels'),
  STORY: tr('Stories'),
  COMMUNITY_CREATE: tr('Creating communities'),
};

export const DURATION_LABEL: Record<RestrictionDuration, string> = {
  '1h': tr('1 hour'),
  '24h': tr('1 day'),
  '7d': tr('1 week'),
  '30d': tr('1 month'),
  permanent: tr('Permanent'),
};

export const REPORT_STATUS_LABEL: Record<string, string> = {
  PENDING: tr('Pending'),
  REVIEWED: tr('Reviewed'),
  DISMISSED: tr('Dismissed'),
  ACTION_TAKEN: tr('Action taken'),
};

export const REASON_PRESETS = [
  tr('Spam or scam'),
  tr('Harassment and abuse'),
  tr('Hate speech'),
  tr('Sexual content'),
  tr('Violence or threats'),
  tr('Misinformation'),
] as const;

export const REPORT_CATEGORY_LABEL: Record<string, string> = {
  SPAM: tr('Spam'),
  SUICIDE_SELF_HARM: tr('Self-harm'),
  IMPERSONATION: tr('Impersonation'),
  VIOLENCE_DANGEROUS_ORGS: tr('Violence'),
  NUDITY_SEXUAL: tr('Sexual content'),
  RESTRICTED_GOODS: tr('Prohibited goods'),
  FRAUD: tr('Fraud'),
  OTHER: tr('Other'),
};

/** Human names for every permission, grouped the way an admin thinks about them. */
export const PERMISSION_GROUPS: Array<{ title: string; items: Array<[string, string]> }> = [
  {
    title: tr('Content moderation'),
    items: [
      ['moderation.panel', tr('Access to the moderation panel')],
      ['post.hide.any', tr('Hide posts')],
      ['post.delete.any', tr('Delete posts')],
      ['post.restore.any', tr('Restore posts')],
      ['comment.hide.any', tr('Hide comments')],
      ['comment.delete.any', tr('Delete comments')],
      ['comment.restore.any', tr('Restore comments')],
      ['reel.hide.any', tr('Hide reels')],
      ['reel.delete.any', tr('Delete reels')],
      ['reel.restore.any', tr('Restore reels')],
      ['story.delete.any', tr('Delete stories')],
      ['community.message.delete', tr('Delete messages in communities')],
      ['community.member.restrict', tr('Restrict community members')],
    ],
  },
  {
    title: tr('Reports'),
    items: [
      ['report.read', tr('View reports')],
      ['report.resolve', tr('Resolve reports')],
    ],
  },
  {
    title: tr('Users'),
    items: [
      ['user.read', tr('View users')],
      ['user.read.private', tr('View email, sessions and IP')],
      ['user.note.write', tr('Write notes about users')],
      ['user.restrict.post', tr('Block posting')],
      ['user.restrict.comment', tr('Block commenting')],
      ['user.restrict.message', tr('Block direct messages')],
      ['user.restrict.reel', tr('Block reels')],
      ['user.restrict.story', tr('Block stories')],
      ['user.restrict.community', tr('Block creating communities')],
      ['user.restrict.revoke', tr('Lift restrictions')],
      ['user.ban.temp', tr('Temporary ban')],
      ['user.ban.permanent', tr('Permanent ban')],
      ['user.unban', tr('Unban')],
    ],
  },
  {
    title: tr('Platform'),
    items: [
      ['dashboard.read', tr('Overview and statistics')],
      ['business.read', tr('Business metrics and revenue')],
      ['flags.read', tr('View features')],
      ['flags.write', tr('Turn features on and off')],
      ['announcement.write', tr('Announcements')],
    ],
  },
  {
    title: tr('Access and security'),
    items: [
      ['roles.read', tr('View roles')],
      ['roles.grant', tr('Grant and revoke roles')],
      ['audit.read', tr('Audit log')],
      ['audit.export', tr('Export the log')],
      ['security.read', tr('Security center')],
      ['security.sessions.read', tr('Exact IPs and cities of staff sessions')],
      ['security.sessions.revoke', tr('End user sessions')],
    ],
  },
];
