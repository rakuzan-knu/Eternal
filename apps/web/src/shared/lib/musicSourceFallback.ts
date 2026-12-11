import type { FeatureKey } from '@social-network/shared-features';
import { integrationsApi } from '@/shared/api/integrationsApi';
import { isFeatureOn } from '@/shared/model/useFeatureSwitchesStore';
import type { SpotifyTrack } from '@/shared/model/useSpotifyPlayerStore';

export type MusicProvider = 'spotify' | 'soundcloud' | 'platform';

const PROVIDER_FEATURE: Record<Exclude<MusicProvider, 'platform'>, FeatureKey> = {
  spotify: 'spotify',
  soundcloud: 'soundcloud',
};

export function trackProvider(track: Pick<SpotifyTrack, 'id' | 'source'>): MusicProvider {
  if (
    track.source === 'soundcloud' ||
    track.id.startsWith('sc-') ||
    track.id.startsWith('soundcloud-')
  ) {
    return 'soundcloud';
  }
  if (track.source === 'platform') return 'platform';
  return 'spotify';
}

export function isProviderPlayable(provider: MusicProvider): boolean {
  if (!isFeatureOn('music')) return false;
  if (provider === 'platform') return true;
  return isFeatureOn(PROVIDER_FEATURE[provider]);
}

export function isTrackPlayable(track: Pick<SpotifyTrack, 'id' | 'source'>): boolean {
  return isProviderPlayable(trackProvider(track));
}

function normalize(value: string | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(feat|ft|official|video|audio|lyrics?|remaster(ed)?)\b\.?/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function score(original: SpotifyTrack, candidate: SpotifyTrack): number {
  const title = normalize(original.title);
  const candTitle = normalize(candidate.title);
  if (!title || !candTitle) return 0;
  let points = 0;
  if (candTitle === title) points += 3;
  else if (candTitle.includes(title) || title.includes(candTitle)) points += 2;
  else return 0;
  const artist = normalize(original.artist).split(' ')[0];
  if (artist && normalize(candidate.artist).includes(artist)) points += 2;
  if (original.durationMs && candidate.durationMs) {
    const diff = Math.abs(original.durationMs - candidate.durationMs);
    if (diff < 5_000) points += 2;
    else if (diff > 30_000) points -= 2;
  }
  return points;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapSpotify(t: any): SpotifyTrack {
  return {
    id: String(t.id),
    title: t.title || t.name || '',
    artist: t.artist || '',
    album: t.album?.name || t.album,
    albumArt: t.albumArt || t.album?.images?.[0]?.url || '',
    durationMs: t.durationMs || t.duration_ms || 180000,
    previewUrl: t.previewUrl || null,
    spotifyUrl: t.spotifyUrl || `https://open.spotify.com/track/${t.id}`,
    source: 'spotify',
  };
}

function mapSoundCloud(t: any): SpotifyTrack {
  const rawId = String(t.id);
  return {
    id: rawId.startsWith('sc-') ? rawId : `sc-${rawId}`,
    title: t.title || '',
    artist: t.artist || t.user?.username || '',
    albumArt: t.albumArt || '',
    durationMs: t.durationMs || 180000,
    previewUrl: null,
    spotifyUrl: t.spotifyUrl || 'https://soundcloud.com',
    source: 'soundcloud',
    streamUrl: t.streamUrl || `/api/integrations/soundcloud/stream/${rawId.replace(/^sc-/, '')}`,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const cache = new Map<string, SpotifyTrack | null>();

/**
 * Finds the same song on another provider that is still switched on, so a
 * playlist keeps playing when an admin turns one music source off.
 */
export async function findSubstituteTrack(track: SpotifyTrack): Promise<SpotifyTrack | null> {
  const from = trackProvider(track);
  const key = `${from}:${track.id}`;
  if (cache.has(key)) {
    const hit = cache.get(key) ?? null;
    if (!hit || isTrackPlayable(hit)) return hit;
  }
  const query = `${track.artist ?? ''} ${track.title ?? ''}`.trim();
  if (!query) return null;
  const targets: Exclude<MusicProvider, 'platform'>[] = (['spotify', 'soundcloud'] as const).filter(
    (p) => p !== from && isProviderPlayable(p),
  );
  for (const target of targets) {
    try {
      const raw: unknown =
        target === 'spotify'
          ? await integrationsApi.searchSpotifyCatalog(query, 8)
          : await integrationsApi.searchSoundCloudCatalog(query, 8);
      if (!Array.isArray(raw)) continue;
      const candidates = raw.filter(Boolean).map(target === 'spotify' ? mapSpotify : mapSoundCloud);
      let best: SpotifyTrack | null = null;
      let bestScore = 2;
      for (const candidate of candidates) {
        const s = score(track, candidate);
        if (s > bestScore) {
          best = candidate;
          bestScore = s;
        }
      }
      if (best) {
        const result = {
          ...best,
          contextName: track.contextName,
          albumArt: best.albumArt || track.albumArt,
        };
        cache.set(key, result);
        return result;
      }
    } catch {
      continue;
    }
  }
  cache.set(key, null);
  return null;
}
