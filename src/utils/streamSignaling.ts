export const ALL_MATCH_KEYS = [
  'r12-0',
  'r12-1',
  'r12-2',
  'r12-3',
  'r12-4',
  'r12-5',
  'r6-0',
  'r6-1',
  'r6-2',
  'sf-0',
  'sf-1',
  'll-0',
  'll-1',
  'final-0',
] as const;

export type MatchKey = (typeof ALL_MATCH_KEYS)[number];

export type StreamQualityKey = '1080p60' | '720p60' | '720p30';

export interface StreamQualityConfig {
  key: StreamQualityKey;
  label: string;
  width: number;
  height: number;
  frameRate: number;
  maxBitrate: number;
}

export const STREAM_QUALITY_PRESETS: Record<StreamQualityKey, StreamQualityConfig> = {
  '1080p60': {
    key: '1080p60',
    label: '1080p 60fps',
    width: 1920,
    height: 1080,
    frameRate: 60,
    maxBitrate: 8_000_000,
  },
  '720p60': {
    key: '720p60',
    label: '720p 60fps',
    width: 1280,
    height: 720,
    frameRate: 60,
    maxBitrate: 4_500_000,
  },
  '720p30': {
    key: '720p30',
    label: '720p 30fps',
    width: 1280,
    height: 720,
    frameRate: 30,
    maxBitrate: 2_500_000,
  },
};

export interface MatchStreamState {
  matchKey: string;
  sessionId: string;
  isLive: boolean;
  previewImage: string;
  qualityLabel: string;
  hostUid: string;
}

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export const MAX_PREVIEW_IMAGE_CHARS = 140_000;
export const MAX_SDP_CHARS = 24_000;
export const MAX_ICE_CANDIDATES = 30;
export const MAX_ICE_CANDIDATE_CHARS = 1_200;

export function isValidMatchKey(key: string): key is MatchKey {
  return (ALL_MATCH_KEYS as readonly string[]).includes(key);
}

export function normalizeQualityLabel(raw: unknown): string {
  if (typeof raw !== 'string') return STREAM_QUALITY_PRESETS['1080p60'].label;
  const trimmed = raw.trim();
  if (trimmed === '1080p 60fps' || trimmed === '720p 60fps' || trimmed === '720p 30fps') {
    return trimmed;
  }
  return STREAM_QUALITY_PRESETS['1080p60'].label;
}

export function buildDisplayMediaConstraints(
  quality: StreamQualityKey,
  shareAudio: boolean
): MediaStreamConstraints {
  const preset = STREAM_QUALITY_PRESETS[quality] || STREAM_QUALITY_PRESETS['1080p60'];
  return {
    video: {
      width: { ideal: preset.width, max: preset.width },
      height: { ideal: preset.height, max: preset.height },
      frameRate: { ideal: preset.frameRate, max: preset.frameRate },
    },
    audio: shareAudio,
  };
}

export function createSafeSignalId(prefix = 'id'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'id';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${cleanPrefix}-${crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `${cleanPrefix}-${Date.now().toString(36)}-${rand}`;
}

export function sanitizePreviewImage(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return '';
  }
  if (trimmed.length > MAX_PREVIEW_IMAGE_CHARS) {
    return '';
  }
  return trimmed;
}

export function sanitizeIceCandidates(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0 && item.length <= MAX_ICE_CANDIDATE_CHARS) {
      out.push(item);
      if (out.length >= MAX_ICE_CANDIDATES) break;
    }
  }
  return out;
}

export function normalizeMatchStream(matchKey: string, raw: unknown): MatchStreamState {
  const empty: MatchStreamState = {
    matchKey,
    sessionId: '',
    isLive: false,
    previewImage: '',
    qualityLabel: STREAM_QUALITY_PRESETS['1080p60'].label,
    hostUid: '',
  };
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Record<string, unknown>;
  const isLive = Boolean(r.isLive);
  return {
    matchKey,
    sessionId: typeof r.sessionId === 'string' ? r.sessionId.slice(0, 128) : '',
    isLive,
    previewImage: isLive ? sanitizePreviewImage(r.previewImage) : '',
    qualityLabel: normalizeQualityLabel(r.qualityLabel),
    hostUid: typeof r.hostUid === 'string' ? r.hostUid.slice(0, 128) : '',
  };
}

export type ViewerConnStatus = 'connecting' | 'connected' | 'preview' | 'offline';

export function shouldAutoConnectViewer(
  stream: MatchStreamState | undefined,
  isLocalHost: boolean
): boolean {
  if (!stream || isLocalHost) return false;
  return Boolean(stream.isLive && stream.sessionId);
}

export type MatchPreviewMode = 'live' | 'admin_share' | 'hidden';

export function getMatchPreviewMode(isLive: boolean, isAdmin: boolean): MatchPreviewMode {
  if (isLive) return 'live';
  return isAdmin ? 'admin_share' : 'hidden';
}

export interface MatchDescriptor {
  matchKey: MatchKey;
  stage: 'r12' | 'r6' | 'sf' | 'll' | 'final';
  index: number;
  slots: number[];
}

export function getMatchSlotsByKey(matchKey: string): MatchDescriptor | null {
  if (!isValidMatchKey(matchKey)) return null;
  const [stageRaw, idxRaw] = matchKey.split('-');
  const index = Number(idxRaw);
  if (stageRaw === 'r12') {
    return { matchKey, stage: 'r12', index, slots: [index * 2 + 1, index * 2 + 2] };
  }
  if (stageRaw === 'r6' || stageRaw === 'sf' || stageRaw === 'll') {
    return { matchKey, stage: stageRaw, index, slots: [index * 2, index * 2 + 1] };
  }
  return { matchKey, stage: 'final', index: 0, slots: [0, 1] };
}

export function getActiveLiveMatchKeys(
  streams: Record<string, MatchStreamState | undefined>,
  localStreams: Record<string, unknown>
): MatchDescriptor[] {
  const active: MatchDescriptor[] = [];
  for (const key of ALL_MATCH_KEYS) {
    const isLive = Boolean(streams[key]?.isLive || localStreams[key]);
    if (!isLive) continue;
    const desc = getMatchSlotsByKey(key);
    if (desc) active.push(desc);
  }
  return active;
}
