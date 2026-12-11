import { describe, expect, it } from 'vitest';
import {
  FEATURES,
  blockedApiFeature,
  blockedSocketFeature,
  blockedWebFeature,
  featureKeyFromFlagKey,
  featuresForApiPath,
  isFeatureEnabled,
  isFeatureKey,
  killSwitchFlagKey,
  normalizeApiPath,
} from './index.js';

describe('feature registry', () => {
  it('has unique keys and valid parents', () => {
    const keys = FEATURES.map((feature) => feature.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const feature of FEATURES) {
      if (feature.parent !== null) expect(isFeatureKey(feature.parent)).toBe(true);
    }
  });

  it('round-trips kill switch keys', () => {
    expect(featureKeyFromFlagKey(killSwitchFlagKey('reels'))).toBe('reels');
    expect(featureKeyFromFlagKey('feature.unknown')).toBeNull();
    expect(featureKeyFromFlagKey('reels')).toBeNull();
  });
});

describe('normalizeApiPath', () => {
  it('strips version prefixes and traversal', () => {
    expect(normalizeApiPath('/v1/reels/feed?x=1')).toBe('/reels/feed');
    expect(normalizeApiPath('/api/v1/Reels/')).toBe('/reels');
    expect(normalizeApiPath('/api/reels')).toBe('/reels');
    expect(normalizeApiPath('/v1/admin/../reels')).toBe('/reels');
    expect(normalizeApiPath('/v1/%2e%2e/reels')).toBe('/reels');
    expect(normalizeApiPath('https://api.example.com/v1/reels')).toBe('/reels');
    expect(normalizeApiPath('//v1//reels')).toBe('/reels');
  });
});

describe('api matching', () => {
  it('maps routes to features with their ancestors', () => {
    expect(featuresForApiPath('/v1/posts/abc/comments')).toEqual(
      expect.arrayContaining(['posts', 'comments']),
    );
    expect(featuresForApiPath('/v1/messenger/communities/1/members')).toEqual(
      expect.arrayContaining(['communities']),
    );
  });

  it('never gates core paths', () => {
    const everythingOff = Object.fromEntries(FEATURES.map((feature) => [feature.key, false]));
    for (const path of [
      '/v1/auth/login',
      '/v1/flags',
      '/v1/admin/flags',
      '/v1/me/permissions',
      '/v1/health/ready',
      '/v1/users/me',
      '/v1/events/stream',
    ]) {
      expect(blockedApiFeature(everythingOff, path)).toBeNull();
    }
  });

  it('keeps github callbacks out of Music Hub', () => {
    expect(blockedApiFeature({ music: false }, '/v1/integrations/github/callback')).toBeNull();
    expect(blockedApiFeature({ github: false }, '/v1/integrations/github/callback')).toBe('github');
    expect(blockedApiFeature({ music: false }, '/v1/integrations/spotify/link')).toBe('music');
  });

  it('gates each integration on its own and through its group', () => {
    expect(blockedApiFeature({ steam: false }, '/v1/integrations/steam/auth')).toBe('steam');
    expect(blockedApiFeature({ music: false }, '/v1/integrations/steam/auth')).toBeNull();
    expect(
      blockedApiFeature({ integrations: false }, '/v1/integrations/twitch/link'),
    ).not.toBeNull();
    expect(
      blockedApiFeature({ integrations: false }, '/v1/integrations/github/callback'),
    ).not.toBeNull();
    expect(blockedApiFeature({ soundcloud: false }, '/v1/integrations/soundcloud/search')).toBe(
      'soundcloud',
    );
    expect(blockedApiFeature({ spotify: false }, '/v1/integrations/soundcloud/search')).toBeNull();
    expect(blockedApiFeature({ music: false }, '/v1/integrations/youtube/desktop/start')).toBe(
      'music',
    );
  });

  it('gates reel and music sub-features separately', () => {
    expect(blockedApiFeature({ reel_comments: false }, '/v1/reels/1/comments')).toBe(
      'reel_comments',
    );
    expect(blockedApiFeature({ reel_comments: false }, '/v1/reels/feed')).toBeNull();
    expect(blockedApiFeature({ reel_upload: false }, '/v1/reels')).toBe('reel_upload');
    expect(blockedApiFeature({ reel_upload: false }, '/v1/reels/1')).toBeNull();
    expect(
      blockedApiFeature({ music_playlists: false }, '/v1/integrations/music/playlists/9/tracks'),
    ).toBe('music_playlists');
    expect(
      blockedApiFeature({ music_playlists: false }, '/v1/integrations/music/liked-tracks'),
    ).toBeNull();
    expect(blockedApiFeature({ reels: false }, '/v1/reels/1/like')).not.toBeNull();
  });

  it('keeps post search under search, not posts', () => {
    expect(blockedApiFeature({ posts: false }, '/v1/posts/search')).toBeNull();
    expect(blockedApiFeature({ search: false }, '/v1/posts/search')).toBe('search');
  });
});

describe('switch semantics', () => {
  it('defaults to enabled', () => {
    expect(isFeatureEnabled({}, 'reels')).toBe(true);
  });

  it('disables children through the parent', () => {
    expect(isFeatureEnabled({ messenger: false }, 'calls')).toBe(false);
    expect(isFeatureEnabled({ communities: false }, 'voice_channels')).toBe(false);
    expect(isFeatureEnabled({ calls: false }, 'messenger')).toBe(true);
    expect(blockedApiFeature({ posts: false }, '/v1/comments/1/like')).not.toBeNull();
  });

  it('gates web routes and sockets', () => {
    expect(blockedWebFeature({ reels: false }, '/reels/123')).toBe('reels');
    expect(blockedWebFeature({ reels: false }, '/messages')).toBeNull();
    expect(blockedSocketFeature({ calls: false }, 'call:initiate')).toBe('calls');
    expect(blockedSocketFeature({ calls: false }, 'jam:join')).toBeNull();
    expect(blockedSocketFeature({ music: false }, 'jam:join')).not.toBeNull();
    expect(blockedSocketFeature({ messenger: false }, 'sendMessage')).toBe('messenger');
    expect(blockedSocketFeature({ messenger: false }, 'call:initiate')).toBe('calls');
    expect(blockedSocketFeature({ messenger: false }, 'heartbeat')).toBeNull();
  });

  it('splits communities into their own switches', () => {
    expect(featuresForApiPath('/messenger/communities/1/members')).not.toContain('messenger');
    expect(
      blockedApiFeature({ community_invites: false }, '/messenger/communities/invites/abc/accept'),
    ).toBe('community_invites');
    expect(
      blockedApiFeature({ community_invites: false }, '/messenger/communities/1/members'),
    ).toBeNull();
    expect(
      blockedApiFeature({ communities: false }, '/messenger/communities/1/bans'),
    ).not.toBeNull();
    expect(blockedApiFeature({ messenger: false }, '/messenger/communities/mine')).toBeNull();
  });
});
