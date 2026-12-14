import { describe, it, expect } from 'vitest';
import {
  isSafePublicHttpUrl,
  isPublicIpAddress,
  sanitizeErrorMessage,
  extractStructuredFactsFromUrls,
  TheSportsDbPublicClient
} from '../services/sportsApis';
import { americanToDecimalOdd, EspnPublicClient, parseFootballClock } from '../services/espnClient';
import { checkDataQuality, mergeRecoveryData, sanitizeRecentMatches } from '../utils/dataQualityValidator';
import { formatIsoDate, normalizeAndValidateMatch } from '../utils/matchNormalizer';
import { buildVerifiedSources } from '../utils/sources';

describe('Sports APIs & SSRF Protection', () => {
  it('blocks private/internal/IPv6/invalid URLs and allows public HTTPS URLs', () => {
    expect(isSafePublicHttpUrl('https://www.flashscore.com/match/123')).toBe(true);
    expect(isSafePublicHttpUrl('http://sofascore.com/team/arsenal')).toBe(true);

    expect(isSafePublicHttpUrl('http://localhost:3000/api/health')).toBe(false);
    expect(isSafePublicHttpUrl('http://app.localhost/api')).toBe(false);
    expect(isSafePublicHttpUrl('http://127.0.0.1:8080')).toBe(false);
    expect(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isSafePublicHttpUrl('http://10.0.0.1/internal')).toBe(false);
    expect(isSafePublicHttpUrl('http://100.64.0.1/cgnat')).toBe(false);
    expect(isSafePublicHttpUrl('http://192.168.1.10/admin')).toBe(false);
    expect(isSafePublicHttpUrl('http://172.16.0.1/db')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::1]:3000/api')).toBe(false);
    expect(isSafePublicHttpUrl('http://[fd00::1]/secret')).toBe(false);
    expect(isSafePublicHttpUrl('http://[fe80::1]/link-local')).toBe(false);
    expect(isSafePublicHttpUrl('http://[::ffff:127.0.0.1]/loop')).toBe(false);
    expect(isSafePublicHttpUrl('http://metadata.google.internal/computeMetadata')).toBe(false);
    expect(isSafePublicHttpUrl('http://2130706433/')).toBe(false);
    expect(isSafePublicHttpUrl('https://user:pass@flashscore.com/')).toBe(false);
    expect(isSafePublicHttpUrl('file:///etc/passwd')).toBe(false);
    expect(isSafePublicHttpUrl('not-a-url')).toBe(false);

    expect(isPublicIpAddress('8.8.8.8')).toBe(true);
    expect(isPublicIpAddress('127.0.0.1')).toBe(false);
    expect(isPublicIpAddress('169.254.169.254')).toBe(false);
    expect(isPublicIpAddress('::ffff:10.0.0.5')).toBe(false);
    expect(sanitizeErrorMessage('GET https://api.example.com?apiKey=secret123 failed')).not.toContain('secret123');
  });

  it('extractStructuredFactsFromUrls filters out unsafe or empty URLs cleanly', async () => {
    const res = await extractStructuredFactsFromUrls([
      'http://localhost:3000',
      'http://127.0.0.1',
      'http://[::1]:3000',
      'file:///etc/passwd',
      ''
    ]);
    expect(res).toEqual([]);
  });

  it('instantiates TheSportsDbPublicClient and EspnPublicClient cleanly', () => {
    const client = new TheSportsDbPublicClient() as any;
    expect(typeof client.searchTeamAndRecentEvents).toBe('function');
    expect(client.baseUrl).toContain('/json/123');

    const espn = new EspnPublicClient();
    expect(typeof espn.collectFullMatchBundle).toBe('function');
    expect(americanToDecimalOdd(-140)).toBe(1.71);
    expect(americanToDecimalOdd(110)).toBe(2.1);
    expect(americanToDecimalOdd(2.15)).toBe(2.15);
  });

  it('parses football clock stoppage time and excludes extra time accurately', () => {
    expect(parseFootballClock("45'+2'")).toEqual({ half: 1, isValidReg: true });
    expect(parseFootballClock("45+3")).toEqual({ half: 1, isValidReg: true });
    expect(parseFootballClock("90'+4'")).toEqual({ half: 2, isValidReg: true });
    expect(parseFootballClock("105'")).toEqual({ half: 3, isValidReg: false });
    expect(parseFootballClock("120'+1'")).toEqual({ half: 3, isValidReg: false });
    expect(parseFootballClock("55'", 1)).toEqual({ half: 1, isValidReg: true });
    expect(parseFootballClock("88'", 2)).toEqual({ half: 2, isValidReg: true });
    expect(parseFootballClock("95'", 3)).toEqual({ half: 3, isValidReg: false });
  });
});

describe('Data Quality & Normalization Accuracy', () => {
  it('flags <10 matches and enriches N/A half-time scores cleanly during recovery merge', () => {
    const baseData = {
      match: { odds: { home: 'N/A', draw: 'N/A', away: 'N/A' } },
      recentMatches: {
        home: [
          {
            date: '2026-04-01',
            opponent: 'Chelsea (D)',
            targetGoalsFT: 2,
            opponentGoalsFT: 1,
            targetGoalsHT: null,
            opponentGoalsHT: null,
            MT1: 'N/A'
          }
        ],
        away: []
      }
    };

    const quality = checkDataQuality(baseData);
    expect(quality.needsRecovery).toBe(true);
    expect(quality.homeMissingHT).toBe(1);

    const merged = mergeRecoveryData(baseData, {
      recentMatches: {
        home: [
          {
            date: '2026-04-01',
            opponent: 'Chelsea',
            targetGoalsHT: 1,
            opponentGoalsHT: 0,
            targetGoalsFT: 2,
            opponentGoalsFT: 1,
            sourceUrl: 'https://www.flashscore.com/match/abc'
          }
        ],
        away: []
      }
    });

    expect(merged.recentMatches.home[0].MT1).toBe('1-0');
    expect(merged.recentMatches.home[0].MT2).toBe('1-1');
    expect(merged.recentMatches.home[0].validationStatus).toBe('VALID');
    expect(merged.recentMatches.home[0].sourceUrl).toBe('https://www.flashscore.com/match/abc');
  });

  it('never turns missing/N/A FT scores into fake 0-0 draws even with schema 0 defaults', () => {
    const normalized = normalizeAndValidateMatch(
      { date: '2026-04-10', opponent: 'Arsenal', score: 'N/A', goalsScored: 0, goalsConceded: 0, MT1: 'N/A', isHome: true },
      'Liverpool',
      0,
      true
    );
    expect(normalized.score).toBe('N/A');
    expect(normalized.validationStatus).toBe('NEEDS_VERIFICATION');

    const [sanitized] = sanitizeRecentMatches([normalized]);
    expect(sanitized.validationStatus).toBe('NEEDS_VERIFICATION');
    expect(sanitized.dataStatus).toBe('NEEDS_VERIFICATION');
  });

  it('fixes 2-digit year dates and extracts (D)/(E) venue tags before stripping opponent string', () => {
    expect(formatIsoDate('12/05/26')).toBe('2026-05-12');
    expect(formatIsoDate('15/11/98')).toBe('1998-11-15');

    const awayTagged = normalizeAndValidateMatch(
      { date: '12/05/26', opponent: 'PSG (E)', score: '1-2', MT1: '0-1' },
      'Marseille',
      0,
      true
    );
    expect(awayTagged.date).toBe('2026-05-12');
    expect(awayTagged.opponentTeam).toBe('PSG');
    expect(awayTagged.isHome).toBe(false);
    expect(awayTagged.homeTeam).toBe('PSG');
    expect(awayTagged.awayTeam).toBe('Marseille');
  });

  it('filters out friendlies, U21 reserves, future dates, and deduplicates matches keeping VALID data', () => {
    const clean = sanitizeRecentMatches([
      {
        date: '2026-04-02',
        opponent: 'Lyon (D)',
        score: '2-0',
        goalsScored: 2,
        goalsConceded: 0,
        targetGoalsFT: 2,
        opponentGoalsFT: 0,
        result: 'W',
        isHome: true,
        timestamp: Date.parse('2026-04-02'),
        MT1: 'N/A',
        MT2: 'N/A',
        competition: 'Ligue 1'
      },
      {
        date: '2026-04-02',
        opponent: 'Olympique Lyonnais',
        opponentTeam: 'Lyon',
        score: '2-0',
        goalsScored: 2,
        goalsConceded: 0,
        targetGoalsFT: 2,
        opponentGoalsFT: 0,
        targetGoalsHT: 1,
        opponentGoalsHT: 0,
        result: 'W',
        isHome: true,
        timestamp: Date.parse('2026-04-02'),
        MT1: '1-0',
        MT2: '1-0',
        competition: 'Ligue 1',
        sourceUrl: 'https://www.espn.com/soccer/match/_/gameId/999'
      },
      {
        date: '2026-04-05',
        opponent: 'FC Zurich',
        score: '3-0',
        goalsScored: 3,
        goalsConceded: 0,
        targetGoalsFT: 3,
        opponentGoalsFT: 0,
        result: 'W',
        isHome: true,
        timestamp: Date.parse('2026-04-05'),
        MT1: '1-0',
        MT2: '2-0',
        competition: 'Club Friendly'
      },
      {
        date: '2099-01-15',
        opponent: 'Real Madrid',
        score: '1-1',
        goalsScored: 1,
        goalsConceded: 1,
        targetGoalsFT: 1,
        opponentGoalsFT: 1,
        result: 'D',
        isHome: false,
        timestamp: Date.parse('2099-01-15'),
        MT1: '0-0',
        MT2: '1-1',
        competition: 'Champions League'
      }
    ]);

    expect(clean).toHaveLength(1);
    expect(clean[0].MT1).toBe('1-0');
    expect(clean[0].validationStatus).toBe('VALID');
  });

  it('never generates synthetic google.com/search pseudo-sources', () => {
    const sources = buildVerifiedSources({
      webSearchQueries: ['Arsenal Chelsea stats'],
      groundingChunks: [
        { web: { uri: 'https://www.espn.com/soccer/team/_/id/359', title: 'Arsenal ESPN' } }
      ]
    });
    expect(sources).toEqual([
      { url: 'https://www.espn.com/soccer/team/_/id/359', name: 'Arsenal ESPN' }
    ]);
  });
});

