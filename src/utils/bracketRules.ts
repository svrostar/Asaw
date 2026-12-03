export type StageKey = 'r12' | 'r6' | 'sf' | 'final';
export type ScheduleStageKey = StageKey | 'third' | 'll';
export type MatchFormat = 'BO1' | 'BO3' | 'BO5' | 'BO7';

export interface Team {
  seed: number;
  name: string;
}

export interface Schedules {
  r12: string[];
  r6: string[];
  sf: string[];
  final: string[];
  third: string[];
  ll: string[];
}

export interface BracketData {
  tournamentTitle: string;
  discordUrl: string;
  teams: Team[];
  r12Winners: (number | null)[];
  r6Winners: (number | null)[];
  sfWinners: (number | null)[];
  thirdWinners: (number | null)[];
  llWinners: (number | null)[];
  fmts: Record<string, string>;
  scores: Record<string, string>;
  champion: number | null;
  schedules: Schedules;
}

export const DEFAULT_TEAMS: Team[] = [
  'Kungkung squad',
  'Omega point',
  'BB SQUAD',
  'Mode Kompe',
  'Persatuan Five Brothers',
  'Tecno pova 8 (A)',
  'titik kumpul rispek',
  'Tecno pova 8 (B)',
  'Kbab',
  'S3RAPHIM TIM A',
  'S3RAPHIM TIM B',
  'LH of The Angels',
].map((name, idx) => ({ seed: idx + 1, name }));

export const TOTAL_TOURNAMENT_MATCHES = 14;

export const DEFAULT_SCHEDULES: Schedules = {
  r12: ['19:00 WITA', '19:30 WITA', '20:00 WITA', '20:30 WITA', '21:00 WITA', '21:30 WITA'],
  r6: ['19:00 WITA', '20:00 WITA', '21:00 WITA'],
  sf: ['19:30 WITA', '20:30 WITA'],
  final: ['21:00 WITA'],
  third: [''],
  ll: ['', ''],
};

export const STAGE_PAIRINGS: Record<StageKey, number[][]> = {
  r12: [
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
    [9, 10],
    [11, 12],
  ],
  r6: [
    [0, 1],
    [2, 3],
    [4, 5],
  ],
  sf: [
    [0, 1],
    [2, 3],
  ],
  final: [[0, 1]],
};

export const PREV_STAGE: Partial<Record<StageKey, StageKey>> = {
  r6: 'r12',
  sf: 'r6',
  final: 'sf',
};

export interface StageMeta {
  key: StageKey;
  title: string;
  subtitle: string;
  auraName: string;
  auraLevel: number;
  color: string;
}

export const STAGES_META: StageMeta[] = [
  { key: 'r12', title: '12 BESAR', subtitle: 'Match 1–6', auraName: 'Aura Badai Petir', auraLevel: 1, color: '#38bdf8' },
  { key: 'r6', title: '6 BESAR', subtitle: 'Match 7–9', auraName: 'Aura Pusaran Void', auraLevel: 2, color: '#a78bfa' },
  { key: 'sf', title: 'SEMIFINAL', subtitle: 'SF 1–2', auraName: 'Aura Api Plasma', auraLevel: 3, color: '#f472b6' },
  { key: 'final', title: 'FINAL', subtitle: 'Grand Final', auraName: 'Aura Cahaya Dewa', auraLevel: 4, color: '#fbbf24' },
];

export const CHAMPION_AURA = {
  title: 'JUARA',
  subtitle: 'Champion',
  auraName: 'Aura Legenda',
  auraLevel: 5,
  color: '#34d399',
};

export function validateAdminEmail(rawEmail: string): { ok: true; email: string } | { ok: false; error: string } {
  const email = rawEmail.trim().toLowerCase();
  if (!email) {
    return { ok: false, error: 'Email admin wajib diisi.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Format email tidak valid. Contoh: nama@gmail.com' };
  }
  if (email.length > 120) {
    return { ok: false, error: 'Email terlalu panjang.' };
  }
  return { ok: true, email };
}

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
export const WEEKDAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function createInitialBracketState(): BracketData {
  return {
    tournamentTitle: 'Bracket',
    discordUrl: '',
    teams: DEFAULT_TEAMS.map((t) => ({ ...t })),
    r12Winners: Array<number | null>(6).fill(null),
    r6Winners: Array<number | null>(3).fill(null),
    sfWinners: Array<number | null>(2).fill(null),
    thirdWinners: [null],
    llWinners: [null, null],
    fmts: {},
    scores: {},
    champion: null,
    schedules: {
      r12: [...DEFAULT_SCHEDULES.r12],
      r6: [...DEFAULT_SCHEDULES.r6],
      sf: [...DEFAULT_SCHEDULES.sf],
      final: [...DEFAULT_SCHEDULES.final],
      third: [...DEFAULT_SCHEDULES.third],
      ll: [...DEFAULT_SCHEDULES.ll],
    },
  };
}

function isValidSeedOrNull(v: unknown): v is number | null {
  return v === null || (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 12);
}

function sanitizeTeamList(raw: unknown, fallback: Team[]): Team[] {
  if (!Array.isArray(raw) || raw.length !== 12) return fallback.map((t) => ({ ...t }));
  return raw.map((item, idx) => {
    const obj = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {};
    const seed = typeof obj.seed === 'number' && Number.isInteger(obj.seed) && obj.seed >= 1 && obj.seed <= 12 ? obj.seed : idx + 1;
    const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
    const name = (rawName || fallback[idx].name).slice(0, 60);
    return { seed, name };
  });
}

function sanitizeWinnerArray(raw: unknown, length: number): (number | null)[] {
  if (!Array.isArray(raw)) return Array<number | null>(length).fill(null);
  return Array.from({ length }, (_, idx) => {
    const v = raw[idx];
    return isValidSeedOrNull(v) ? v : null;
  });
}

function sanitizeScheduleArray(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  return fallback.map((fb, idx) => {
    const v = raw[idx];
    return typeof v === 'string' ? v.trim().slice(0, 80) : fb;
  });
}

function sanitizeStringMap(raw: unknown, maxKeys = 20, maxValLen = 20): Record<string, string> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, maxKeys);
  const out: Record<string, string> = {};
  for (const [k, v] of entries) {
    if (/^[a-z0-9]+-\d+$/.test(k) && typeof v === 'string' && v.trim()) {
      out[k] = v.trim().slice(0, maxValLen);
    }
  }
  return out;
}

export function normalizeBracketData(raw: unknown): BracketData {
  const d = createInitialBracketState();
  if (!raw || typeof raw !== 'object') return d;
  const p = raw as Record<string, unknown>;
  const s = typeof p.schedules === 'object' && p.schedules !== null ? (p.schedules as Record<string, unknown>) : {};
  const rawTitle = typeof p.tournamentTitle === 'string' ? p.tournamentTitle.trim() : '';
  const rawDiscord = typeof p.discordUrl === 'string' ? p.discordUrl.trim() : '';
  const discordUrl = /^https?:\/\/.+$/i.test(rawDiscord) ? rawDiscord.slice(0, 300) : '';

  const normalized: BracketData = {
    tournamentTitle: (rawTitle || d.tournamentTitle).slice(0, 80),
    discordUrl,
    teams: sanitizeTeamList(p.teams, d.teams),
    r12Winners: sanitizeWinnerArray(p.r12Winners, 6),
    r6Winners: sanitizeWinnerArray(p.r6Winners, 3),
    sfWinners: sanitizeWinnerArray(p.sfWinners, 2),
    thirdWinners: sanitizeWinnerArray(p.thirdWinners, 1),
    llWinners: sanitizeWinnerArray(p.llWinners, 2),
    fmts: sanitizeStringMap(p.fmts, 20, 10),
    scores: sanitizeStringMap(p.scores, 20, 20),
    champion: isValidSeedOrNull(p.champion) ? p.champion : null,
    schedules: {
      r12: sanitizeScheduleArray(s.r12, DEFAULT_SCHEDULES.r12),
      r6: sanitizeScheduleArray(s.r6, DEFAULT_SCHEDULES.r6),
      sf: sanitizeScheduleArray(s.sf, DEFAULT_SCHEDULES.sf),
      final: sanitizeScheduleArray(s.final, DEFAULT_SCHEDULES.final),
      third: sanitizeScheduleArray(s.third, DEFAULT_SCHEDULES.third),
      ll: sanitizeScheduleArray(s.ll, DEFAULT_SCHEDULES.ll),
    },
  };

  return cleanBracketWinners(normalized);
}

export function getTeamBySeed(data: BracketData, seed: number | null): Team | null {
  if (!seed) return null;
  return data.teams.find((t) => t.seed === seed) || null;
}

export function getMatchWinner(data: BracketData, stage: ScheduleStageKey, index: number): number | null {
  if (stage === 'final') return data.champion;
  if (stage === 'r12') return data.r12Winners[index] ?? null;
  if (stage === 'r6') return data.r6Winners[index] ?? null;
  if (stage === 'sf') return data.sfWinners[index] ?? null;
  if (stage === 'third') return data.thirdWinners[index] ?? null;
  return data.llWinners[index] ?? null;
}

export function getR6Loser(data: BracketData, r6MatchIndex: number): number | null {
  const winner = data.r6Winners[r6MatchIndex];
  if (!winner) return null;
  const participants = STAGE_PAIRINGS.r6[r6MatchIndex].map((r12Idx) => data.r12Winners[r12Idx]).filter((s): s is number => Boolean(s));
  return participants.find((s) => s !== winner) ?? null;
}

export function getFeedSeed(data: BracketData, stage: ScheduleStageKey, slotRef: number): number | null {
  if (stage === 'r12') return slotRef;
  if (stage === 'third') return getSfLoser(data, slotRef);
  if (stage === 'll') {
    if (slotRef === 0) return getR6Loser(data, 0);
    if (slotRef === 1) return getR6Loser(data, 1);
    if (slotRef === 2) return getMatchWinner(data, 'll', 0);
    return getR6Loser(data, 2);
  }
  if (stage === 'sf' && slotRef === 3) return getMatchWinner(data, 'll', 1);
  const prev = PREV_STAGE[stage as StageKey];
  if (!prev) return null;
  return getMatchWinner(data, prev, slotRef);
}

export function getSfParticipants(data: BracketData, sfMatchIndex: number): (number | null)[] {
  return STAGE_PAIRINGS.sf[sfMatchIndex].map((slotRef) => getFeedSeed(data, 'sf', slotRef));
}

export function getSfLoser(data: BracketData, sfMatchIndex: number): number | null {
  const winner = data.sfWinners[sfMatchIndex];
  if (!winner) return null;
  const parts = getSfParticipants(data, sfMatchIndex);
  return parts.find((s): s is number => Boolean(s) && s !== winner) ?? null;
}

export function getPlaceholderLabel(stage: ScheduleStageKey, slotRef: number): string {
  switch (stage) {
    case 'r12':
      return `Peserta ${slotRef}`;
    case 'r6':
      return `Pemenang M${slotRef + 1}`;
    case 'sf':
      return slotRef === 3 ? 'Pemenang L VS L 2' : `Pemenang M${slotRef + 7}`;
    case 'final':
      return `Pemenang SF ${slotRef + 1}`;
    case 'third':
      return `Kalah SF ${slotRef + 1}`;
    case 'll':
      if (slotRef === 0) return 'Kalah M7';
      if (slotRef === 1) return 'Kalah M8';
      if (slotRef === 2) return 'Pemenang L VS L 1';
      return 'Kalah M9';
  }
}

export function getMatchTitle(stage: ScheduleStageKey, index: number): string {
  if (stage === 'r12') return `M${index + 1}`;
  if (stage === 'r6') return `M${index + 7}`;
  if (stage === 'sf') return `SEMIFINAL ${index + 1}`;
  if (stage === 'll') return index === 0 ? 'L VS L 1' : 'L VS L 2';
  if (stage === 'third') return 'L VS L';
  return '★ PARTAI PUNCAK';
}

export function cleanBracketWinners(input: BracketData): BracketData {
  const next: BracketData = {
    ...input,
    teams: input.teams.map((t) => ({ ...t })),
    r12Winners: [...input.r12Winners],
    r6Winners: [...input.r6Winners],
    sfWinners: [...input.sfWinners],
    thirdWinners: [...input.thirdWinners],
    llWinners: [input.llWinners[0] ?? null, input.llWinners[1] ?? null],
    fmts: { ...input.fmts },
    scores: { ...input.scores },
    schedules: {
      r12: [...input.schedules.r12],
      r6: [...input.schedules.r6],
      sf: [...input.schedules.sf],
      final: [...input.schedules.final],
      third: [...input.schedules.third],
      ll: [...input.schedules.ll],
    },
  };

  next.r6Winners = next.r6Winners.map((w, i) => {
    if (!w) return null;
    const validSeeds = STAGE_PAIRINGS.r6[i].map((j) => next.r12Winners[j]);
    return validSeeds.includes(w) ? w : null;
  });

  const ll0Candidates = [0, 1].map((j) => getR6Loser(next, j));
  const ll0 = next.llWinners[0] && ll0Candidates.includes(next.llWinners[0]) ? next.llWinners[0] : null;
  const ll1Candidates = [ll0, getR6Loser(next, 2)];
  const ll1 = next.llWinners[1] && ll1Candidates.includes(next.llWinners[1]) ? next.llWinners[1] : null;
  next.llWinners = [ll0, ll1];

  next.sfWinners = next.sfWinners.map((w, i) => {
    if (!w) return null;
    return getSfParticipants(next, i).includes(w) ? w : null;
  });

  const thirdCandidates = [0, 1].map((i) => getSfLoser(next, i));
  next.thirdWinners = [next.thirdWinners[0] && thirdCandidates.includes(next.thirdWinners[0]) ? next.thirdWinners[0] : null];

  if (next.champion && !next.sfWinners.includes(next.champion)) {
    next.champion = null;
  }

  return next;
}

export function toggleMatchWinner(data: BracketData, stage: ScheduleStageKey, index: number, seed: number): BracketData {
  const next = cleanBracketWinners(data);
  if (stage === 'final') {
    next.champion = next.champion === seed ? null : seed;
  } else if (stage === 'r12') {
    next.r12Winners[index] = next.r12Winners[index] === seed ? null : seed;
  } else if (stage === 'r6') {
    next.r6Winners[index] = next.r6Winners[index] === seed ? null : seed;
  } else if (stage === 'sf') {
    next.sfWinners[index] = next.sfWinners[index] === seed ? null : seed;
  } else if (stage === 'third') {
    next.thirdWinners[index] = next.thirdWinners[index] === seed ? null : seed;
  } else {
    next.llWinners[index] = next.llWinners[index] === seed ? null : seed;
  }
  return cleanBracketWinners(next);
}

export function updateTeamName(data: BracketData, seed: number, rawName: string): { ok: true; data: BracketData } | { ok: false; error: string } {
  const trimmed = rawName.trim();
  if (!trimmed) return { ok: false, error: 'Nama tim tidak boleh kosong.' };
  if (trimmed.length > 60) return { ok: false, error: 'Nama tim maksimal 60 karakter.' };
  const next = cleanBracketWinners(data);
  next.teams = next.teams.map((t) => (t.seed === seed ? { ...t, name: trimmed } : t));
  return { ok: true, data: next };
}

export function updateTournamentTitle(data: BracketData, rawTitle: string): { ok: true; data: BracketData } | { ok: false; error: string } {
  const trimmed = rawTitle.trim();
  if (!trimmed) return { ok: false, error: 'Judul turnamen tidak boleh kosong.' };
  if (trimmed.length > 80) return { ok: false, error: 'Judul turnamen maksimal 80 karakter.' };
  return { ok: true, data: { ...data, tournamentTitle: trimmed } };
}

export function updateMatchFormat(data: BracketData, stage: ScheduleStageKey, index: number, rawFmt: string): { ok: true; data: BracketData } | { ok: false; error: string } {
  const u = rawFmt.trim().toUpperCase().replace(/\s+/g, '');
  if (!/^BO[1357]$/.test(u)) {
    return { ok: false, error: 'Isi BO1, BO3, BO5, atau BO7.' };
  }
  const key = `${stage}-${index}`;
  return { ok: true, data: { ...data, fmts: { ...data.fmts, [key]: u } } };
}

export function updateMatchScore(data: BracketData, stage: ScheduleStageKey, index: number, rawScore: string): { ok: true; data: BracketData } | { ok: false; error: string } {
  const trimmed = rawScore.trim();
  const key = `${stage}-${index}`;
  const scores = { ...data.scores };
  if (!trimmed) {
    delete scores[key];
    return { ok: true, data: { ...data, scores } };
  }
  if (!/^\d{1,2}-\d{1,2}$/.test(trimmed)) {
    return { ok: false, error: 'Format skor harus seperti 3-1.' };
  }
  scores[key] = trimmed;
  return { ok: true, data: { ...data, scores } };
}

export function updateMatchSchedule(data: BracketData, stage: ScheduleStageKey, index: number, scheduleText: string): BracketData {
  const next = cleanBracketWinners(data);
  next.schedules[stage][index] = scheduleText.trim().slice(0, 80);
  return next;
}

export function updateDiscordUrl(data: BracketData, rawUrl: string): { ok: true; data: BracketData } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
    return { ok: false, error: 'Link harus diawali https:// atau http://' };
  }
  if (trimmed.length > 300) {
    return { ok: false, error: 'Link Discord maksimal 300 karakter.' };
  }
  return { ok: true, data: { ...data, discordUrl: trimmed } };
}

export function formatScheduleInput(dateStr: string, timeStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d || !timeStr) return '';
  const wd = WEEKDAYS_SHORT[new Date(y, m - 1, d).getDay()];
  return `${wd} ${d} ${MONTHS_SHORT[m - 1]} ${y} · ${timeStr} WITA`;
}

export function parseScheduleInput(scheduleText: string): { date: string; time: string } {
  const m = scheduleText.match(/(\d{1,2}) (\w{3}) (\d{4}) · (\d{2}:\d{2})/);
  if (m) {
    const monthIdx = MONTHS_SHORT.indexOf(m[2]);
    if (monthIdx >= 0) {
      return {
        date: `${m[3]}-${String(monthIdx + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`,
        time: m[4],
      };
    }
  }
  const timeMatch = scheduleText.match(/\d{2}:\d{2}/);
  return { date: '', time: timeMatch ? timeMatch[0] : '' };
}

export function formatScheduleLabel(scheduleText: string): string {
  const tx = scheduleText.trim();
  if (!tx) return 'Belum dijadwalkan';
  const m = tx.match(/(\d{1,2}) (\w{3}) (\d{4}) · (\d{2}:\d{2})/);
  if (m) {
    const monthIdx = MONTHS_SHORT.indexOf(m[2]);
    const monthName = monthIdx >= 0 ? MONTHS_LONG[monthIdx] : m[2];
    return `${m[1]} ${monthName} ${m[3]} · ${m[4]} WITA`;
  }
  return tx;
}

export function countCompletedMatches(data: BracketData): number {
  return (
    [...data.r12Winners, ...data.r6Winners, ...data.sfWinners, ...data.llWinners].filter(Boolean).length +
    (data.champion ? 1 : 0)
  );
}
