import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAMPION_AURA,
  cleanBracketWinners,
  countCompletedMatches,
  createInitialBracketState,
  DEFAULT_TEAMS,
  formatScheduleInput,
  formatScheduleLabel,
  getFeedSeed,
  getMatchTitle,
  getR6Loser,
  getSfLoser,
  normalizeBracketData,
  parseScheduleInput,
  STAGES_META,
  toggleMatchWinner,
  updateDiscordUrl,
  updateMatchFormat,
  updateMatchSchedule,
  updateMatchScore,
  updateTeamName,
  validateAdminEmail,
} from './bracketRules';

test('createInitialBracketState provides exact 12 default clubs and 0 completed matches', () => {
  const state = createInitialBracketState();
  assert.equal(state.teams.length, 12);
  assert.equal(state.teams[0].name, 'Kungkung squad');
  assert.equal(state.teams[11].name, 'LH of The Angels');
  assert.deepEqual(state.teams, DEFAULT_TEAMS);
  assert.equal(countCompletedMatches(state), 0);
});

test('winning progression flows through R12 -> R6 -> 3-team L VS L (2 matches) -> Semifinal -> Final -> Champion', () => {
  let state = createInitialBracketState();

  // R12 M1..M6 winners: seeds 1, 3, 5, 7, 9, 11
  [1, 3, 5, 7, 9, 11].forEach((seed, idx) => {
    state = toggleMatchWinner(state, 'r12', idx, seed);
  });
  assert.equal(countCompletedMatches(state), 6);
  assert.equal(getFeedSeed(state, 'r6', 0), 1);
  assert.equal(getFeedSeed(state, 'r6', 1), 3);

  // R6 M7 (seed 1 wins -> seed 3 loses), M8 (seed 5 wins -> seed 7 loses), M9 (seed 9 wins -> seed 11 loses)
  state = toggleMatchWinner(state, 'r6', 0, 1);
  state = toggleMatchWinner(state, 'r6', 1, 5);
  state = toggleMatchWinner(state, 'r6', 2, 9);

  assert.equal(getR6Loser(state, 0), 3);
  assert.equal(getR6Loser(state, 1), 7);
  assert.equal(getR6Loser(state, 2), 11);
  assert.equal(getFeedSeed(state, 'll', 0), 3);
  assert.equal(getFeedSeed(state, 'll', 1), 7);
  assert.equal(getFeedSeed(state, 'll', 3), 11);

  // L VS L 1: seed 3 defeats seed 7 -> advances to L VS L 2 slot 0
  state = toggleMatchWinner(state, 'll', 0, 3);
  assert.equal(getFeedSeed(state, 'll', 2), 3);

  // L VS L 2: seed 11 defeats seed 3 -> advances to SF2 slot 2
  state = toggleMatchWinner(state, 'll', 1, 11);
  assert.equal(getFeedSeed(state, 'sf', 3), 11);

  // Semifinal 1 (seed 1 wins), Semifinal 2 (seed 11 wins)
  state = toggleMatchWinner(state, 'sf', 0, 1);
  state = toggleMatchWinner(state, 'sf', 1, 11);
  assert.equal(getSfLoser(state, 0), 5);

  // Final (seed 11 wins championship)
  state = toggleMatchWinner(state, 'final', 0, 11);
  assert.equal(state.champion, 11);
  assert.equal(countCompletedMatches(state), 14);

  // Changing R12 M6 winner from 11 to 12 keeps M9 winner (seed 9) and L VS L 1 (seed 3) valid,
  // but clears L VS L 2 (Kalah M9 changed from 11 to 12), SF2, and champion
  state = toggleMatchWinner(state, 'r12', 5, 12);
  assert.equal(state.r6Winners[2], 9);
  assert.equal(state.llWinners[0], 3);
  assert.equal(state.llWinners[1], null);
  assert.equal(state.sfWinners[1], null);
  assert.equal(state.champion, null);

  // Changing R12 M5 winner from 9 to 10 clears M9 winner (seed 9) as well
  state = toggleMatchWinner(state, 'r12', 4, 10);
  assert.equal(state.r6Winners[2], null);
});

test('team name edit, BO format, score, schedule, and discord link validation work properly', () => {
  const initial = createInitialBracketState();

  const badTeam = updateTeamName(initial, 1, '   ');
  assert.equal(badTeam.ok, false);

  const goodTeam = updateTeamName(initial, 1, 'Kungkung Elite');
  assert.equal(goodTeam.ok, true);
  if (goodTeam.ok) {
    assert.equal(goodTeam.data.teams[0].name, 'Kungkung Elite');
  }

  const badFmt = updateMatchFormat(initial, 'r12', 0, 'BO2');
  assert.equal(badFmt.ok, false);

  const goodFmt = updateMatchFormat(initial, 'r12', 0, 'bo3');
  assert.equal(goodFmt.ok, true);
  if (goodFmt.ok) {
    assert.equal(goodFmt.data.fmts['r12-0'], 'BO3');
  }

  const badScore = updateMatchScore(initial, 'r12', 0, 'abc');
  assert.equal(badScore.ok, false);

  const goodScore = updateMatchScore(initial, 'r12', 0, '2-1');
  assert.equal(goodScore.ok, true);
  if (goodScore.ok) {
    assert.equal(goodScore.data.scores['r12-0'], '2-1');
  }

  const badDiscord = updateDiscordUrl(initial, 'javascript:alert(1)');
  assert.equal(badDiscord.ok, false);

  const goodDiscord = updateDiscordUrl(initial, 'https://discord.gg/test123');
  assert.equal(goodDiscord.ok, true);
  if (goodDiscord.ok) {
    assert.equal(goodDiscord.data.discordUrl, 'https://discord.gg/test123');
  }
});

test('schedule formatting, parsing, and normalization handle edge cases', () => {
  const formatted = formatScheduleInput('2026-12-03', '20:30');
  assert.match(formatted, /3 Des 2026 · 20:30 WITA$/);
  assert.deepEqual(parseScheduleInput(formatted), { date: '2026-12-03', time: '20:30' });
  assert.equal(formatScheduleLabel(formatted), '3 Desember 2026 · 20:30 WITA');
  assert.equal(formatScheduleLabel(''), 'Belum dijadwalkan');

  const updated = updateMatchSchedule(createInitialBracketState(), 'final', 0, formatted);
  assert.equal(updated.schedules.final[0], formatted);

  const normalized = normalizeBracketData({
    tournamentTitle: 'Piala Nusantara',
    discordUrl: 'invalid-url',
    r12Winners: [1, 99, null, 4, 5, 6],
  });
  assert.equal(normalized.tournamentTitle, 'Piala Nusantara');
  assert.equal(normalized.discordUrl, '');
  assert.equal(normalized.r12Winners[1], null);
  assert.equal(normalized.teams.length, 12);
  assert.equal(getMatchTitle('final', 0), '★ PARTAI PUNCAK');
  assert.deepEqual(cleanBracketWinners(normalized).r12Winners.length, 6);
});

test('validateAdminEmail and stage aura metadata behave consistently', () => {
  assert.equal(validateAdminEmail('').ok, false);
  assert.equal(validateAdminEmail('bukan-email').ok, false);
  const valid = validateAdminEmail(' AzkaSaluran@Gmail.com ');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.email, 'azkasaluran@gmail.com');
  }

  assert.deepEqual(
    STAGES_META.map((s) => s.auraLevel),
    [1, 2, 3, 4]
  );
  assert.equal(CHAMPION_AURA.auraLevel, 5);
  assert.equal(CHAMPION_AURA.auraName, 'Aura Legenda');
});
