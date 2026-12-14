import axios from "axios";
import { QuantifiedQualitativeContext, RecentMatch, Sport, TotalsOddsLine } from "../types";

const ESPN_TIMEOUT_MS = 7000;
const ESPN_SUMMARY_TIMEOUT_MS = 6000;

export interface EspnTeamRef {
  id: string;
  name: string;
  shortName: string;
  espnSport: "soccer" | "basketball" | "hockey" | "rugby";
  leagueSlug: string;
  location?: string;
}

export interface EspnH2HMatch {
  date: string;
  competition: string;
  venue: string;
  home: string;
  away: string;
  score: string;
  mt1?: string;
  mt2?: string;
  homeTeam: string;
  awayTeam: string;
  goalsHome: number;
  goalsAway: number;
  MT1?: string;
  MT2?: string;
  ageMonths: number;
  sourceUrl: string;
}

export interface EspnVerifiedBundle {
  homeTeamRef: EspnTeamRef;
  awayTeamRef: EspnTeamRef;
  competition: string;
  matchDateIso?: string;
  upcomingEventId?: string;
  upcomingEventUrl?: string;
  recentMatches: { home: RecentMatch[]; away: RecentMatch[] };
  venueMatches: { home: RecentMatch[]; away: RecentMatch[] };
  h2hMatches: EspnH2HMatch[];
  totalsOdds: TotalsOddsLine[];
  standings: {
    home: { rank: number; played: number; points: number; goalsFor: number; goalsAgainst: number; ppg: number };
    away: { rank: number; played: number; points: number; goalsFor: number; goalsAgainst: number; ppg: number };
  };
  quantifiedContext: Partial<QuantifiedQualitativeContext> & {
    shotsOnTargetAvgHome?: number | null;
    shotsOnTargetAvgAway?: number | null;
    totalShotsAvgHome?: number | null;
    totalShotsAvgAway?: number | null;
    leadersSummaryHome?: string;
    leadersSummaryAway?: string;
    venueName?: string;
  };
  sources: Array<{ name: string; url: string }>;
}

export function americanToDecimalOdd(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const num = typeof raw === "string" ? parseFloat(raw.replace(/[^0-9.+-]/g, "")) : Number(raw);
  if (!Number.isFinite(num) || num === 0) return undefined;
  if (num > 1.0 && num < 50 && !String(raw).startsWith("+") && !String(raw).startsWith("-")) {
    return Math.round(num * 100) / 100;
  }
  if (num <= -100) {
    return Math.round((1 + 100 / Math.abs(num)) * 100) / 100;
  }
  if (num >= 100) {
    return Math.round((1 + num / 100) * 100) / 100;
  }
  return undefined;
}

function mapAppSportToEspn(sport: Sport | string): "soccer" | "basketball" | "hockey" | "rugby" | null {
  const s = String(sport || "football").toLowerCase();
  if (s === "football" || s === "soccer") return "soccer";
  if (s === "basketball") return "basketball";
  if (s === "hockey") return "hockey";
  if (s === "rugby") return "rugby";
  return null;
}

function webSportSlug(espnSport: "soccer" | "basketball" | "hockey" | "rugby", leagueSlug: string): string {
  if (espnSport === "soccer") return "soccer";
  if (espnSport === "hockey") return leagueSlug === "nhl" ? "nhl" : "hockey";
  if (espnSport === "basketball") return leagueSlug === "nba" ? "nba" : "mens-college-basketball";
  return "rugby";
}

function normalizeNameForCompare(s: string): string {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|cf|ac|as|sc|ss|ssc|us|ud|rc|cd|ca|bk|hc|bc|ogc|osc|stade|club|athletic|atletico)\b/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function teamMatchScore(candidateName: string, queryName: string): number {
  const na = normalizeNameForCompare(candidateName);
  const nb = normalizeNameForCompare(queryName);
  if (!na || !nb) return 0;
  if (na === nb) return 100;

  const ta = na.split(" ").filter((t) => t.length >= 2);
  const tb = nb.split(" ").filter((t) => t.length >= 2);
  if (ta.length === 0 || tb.length === 0) return 0;

  const allBInA = tb.every((tok) => ta.includes(tok));
  const allAInB = ta.every((tok) => tb.includes(tok));
  if (allBInA && allAInB) return 95;
  if (allBInA && ta.length === tb.length + 1) return 80;
  if (allAInB && tb.length === ta.length + 1) return 75;
  if (allBInA) return 60 - Math.min(20, (ta.length - tb.length) * 8);
  if (allAInB) return 55 - Math.min(20, (tb.length - ta.length) * 8);

  if (na.includes(nb) || nb.includes(na)) return 30;
  return 0;
}

function teamsMatchLoosely(a: string, b: string): boolean {
  return teamMatchScore(a, b) >= 50;
}

export function parseFootballClock(
  clockDisplay: string | undefined,
  periodNumber?: number
): { half: 1 | 2 | 3; isValidReg: boolean } {
  if (typeof periodNumber === "number" && Number.isFinite(periodNumber) && periodNumber > 0) {
    if (periodNumber === 1) return { half: 1, isValidReg: true };
    if (periodNumber === 2) return { half: 2, isValidReg: true };
    return { half: 3, isValidReg: false };
  }

  const raw = String(clockDisplay || "").trim();
  if (!raw) return { half: 1, isValidReg: false };
  if (/^\s*45\s*['’]?\s*\+/i.test(raw)) return { half: 1, isValidReg: true };
  if (/^\s*90\s*['’]?\s*\+/i.test(raw)) return { half: 2, isValidReg: true };
  if (/^\s*(9[1-9]|1[0-2]\d)\s*['’]?(?:\+\d+)?/i.test(raw)) return { half: 3, isValidReg: false };
  const m = raw.match(/(\d+)/);
  if (!m) return { half: 1, isValidReg: false };
  const minute = parseInt(m[1], 10);
  if (minute <= 45) return { half: 1, isValidReg: true };
  if (minute <= 90) return { half: 2, isValidReg: true };
  return { half: 3, isValidReg: false };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export class EspnPublicClient {
  private siteBase = "https://site.api.espn.com/apis/site/v2/sports";
  private v2Base = "https://site.api.espn.com/apis/v2/sports";
  private searchUrl = "https://site.web.api.espn.com/apis/common/v3/search";

  async searchTeam(teamName: string, sport: Sport | string): Promise<EspnTeamRef | null> {
    const espnSport = mapAppSportToEspn(sport);
    if (!espnSport) return null;

    const wantsWomen = /\b(feminin|féminin|women|woman|wnba|wsl)\b/i.test(teamName);
    const wantsYouth = /\b(u19|u20|u21|u23|youth)\b/i.test(teamName);

    try {
      const res = await axios.get(this.searchUrl, {
        params: { query: teamName.trim(), type: "team", limit: 15 },
        timeout: ESPN_TIMEOUT_MS
      });
      const items: any[] = res.data?.items || [];
      const candidates = items.filter((it) => {
        if (it?.sport !== espnSport) return false;
        const league = String(it?.league || "").toLowerCase();
        const name = String(it?.displayName || "").toLowerCase();
        if (league.includes("friendly")) return false;
        if (!wantsYouth && /\b(u18|u19|u20|u21|u23|youth|juniors?|ii|b)\b/i.test(name)) return false;
        if (!wantsWomen && (league.includes("wchampions") || league.includes(".w.") || league === "wnba" || league.includes("nwsl") || league.includes("wsl"))) {
          return false;
        }
        return Boolean(it?.id && it?.league);
      });

      if (candidates.length === 0) return null;

      const majorLeagues = new Set([
        "ita.1", "eng.1", "esp.1", "fra.1", "ger.1", "ned.1", "por.1", "tur.1", "bel.1", "sco.1", "usa.1",
        "uefa.champions", "uefa.europa", "eng.2", "fra.2", "esp.2", "ger.2", "ita.2", "bra.1", "arg.1", "mex.1",
        "nba", "nhl", "mens-college-basketball"
      ]);

      candidates.sort((a, b) => {
        const scoreA = teamMatchScore(a.displayName || "", teamName) + (majorLeagues.has(String(a.league).toLowerCase()) ? 25 : 0);
        const scoreB = teamMatchScore(b.displayName || "", teamName) + (majorLeagues.has(String(b.league).toLowerCase()) ? 25 : 0);
        return scoreB - scoreA;
      });

      const best = candidates[0];
      return {
        id: String(best.id),
        name: String(best.displayName),
        shortName: String(best.shortDisplayName || best.displayName),
        espnSport,
        leagueSlug: String(best.league)
      };
    } catch {
      return null;
    }
  }

  private async fetchScheduleEvents(
    espnSport: "soccer" | "basketball" | "hockey" | "rugby",
    leagueSlug: string,
    teamId: string,
    season?: number
  ): Promise<any[]> {
    const seasonParam = season ? `?season=${season}` : "";
    const paths =
      espnSport === "soccer"
        ? [`${this.siteBase}/soccer/all/teams/${teamId}/schedule${seasonParam}`, `${this.siteBase}/soccer/${leagueSlug}/teams/${teamId}/schedule${seasonParam}`]
        : [`${this.siteBase}/${espnSport}/${leagueSlug}/teams/${teamId}/schedule${seasonParam}`];

    for (const url of paths) {
      try {
        const res = await axios.get(url, { timeout: ESPN_TIMEOUT_MS });
        const evs = res.data?.events;
        if (Array.isArray(evs) && evs.length > 0) return evs;
      } catch {
        // try next path
      }
    }
    return [];
  }

  private async fetchSummary(
    espnSport: "soccer" | "basketball" | "hockey" | "rugby",
    leagueSlug: string,
    eventId: string
  ): Promise<any | null> {
    const paths =
      espnSport === "soccer"
        ? [`${this.siteBase}/soccer/all/summary?event=${eventId}`, `${this.siteBase}/soccer/${leagueSlug}/summary?event=${eventId}`]
        : [`${this.siteBase}/${espnSport}/${leagueSlug}/summary?event=${eventId}`];

    for (const url of paths) {
      try {
        const res = await axios.get(url, { timeout: ESPN_SUMMARY_TIMEOUT_MS });
        if (res.data && typeof res.data === "object") return res.data;
      } catch {
        // try fallback summary endpoint
      }
    }
    return null;
  }

  private isCompletedValidEvent(ev: any): boolean {
    const statusType = ev?.competitions?.[0]?.status?.type;
    if (!statusType?.completed) return false;
    const statusDesc = `${statusType?.name || ""} ${statusType?.state || ""} ${statusType?.description || ""} ${statusType?.detail || ""}`.toLowerCase();
    if (/cancel|postpon|abandon|forfeit|walkover|suspend|void|awarded/.test(statusDesc)) return false;
    const ts = Date.parse(ev?.date || "");
    if (!Number.isFinite(ts) || ts > Date.now() + 3600000) return false;
    return this.isOfficialSeniorEvent(ev);
  }

  private isOfficialSeniorEvent(ev: any): boolean {
    const comp = String(ev?.season?.displayName || ev?.league?.name || ev?.league?.slug || "").toLowerCase();
    const title = String(ev?.name || "").toLowerCase();
    if (comp.includes("friendly") || comp.includes("amical") || comp.includes("preseason") || comp.includes("exhibition")) return false;
    if (/\b(u18|u19|u20|u21|u23)\b/.test(title)) return false;
    return true;
  }

  private buildRecentMatchFromSummary(
    ev: any,
    summary: any | null,
    targetTeamRef: EspnTeamRef,
    appSport: Sport | string
  ): {
    match: RecentMatch;
    shotsOnTarget?: number;
    totalShots?: number;
  } | null {
    const comp = ev?.competitions?.[0];
    const competitors: any[] = summary?.header?.competitions?.[0]?.competitors || comp?.competitors || [];
    if (competitors.length < 2) return null;

    const targetComp =
      competitors.find((c) => String(c?.id || c?.team?.id) === targetTeamRef.id) ||
      competitors.find((c) => teamsMatchLoosely(c?.team?.displayName || "", targetTeamRef.name));
    const oppComp = competitors.find((c) => c !== targetComp);
    if (!targetComp || !oppComp) return null;

    const targetIsHome = targetComp.homeAway === "home";
    const oppName = String(oppComp?.team?.displayName || oppComp?.team?.shortDisplayName || "Adversaire");
    const eventId = String(ev.id);
    const dateIso = String(ev.date || "").slice(0, 10);
    const timestamp = Date.parse(ev.date || "") || Date.now();
    const competitionName = String(
      summary?.header?.league?.name || ev?.season?.displayName || ev?.league?.name || targetTeamRef.leagueSlug
    );
    const espnLink =
      (Array.isArray(ev?.links) ? ev.links.find((l: any) => l?.href?.includes("espn.com"))?.href : undefined) ||
      `https://www.espn.com/${webSportSlug(targetTeamRef.espnSport, targetTeamRef.leagueSlug)}/match/_/gameId/${eventId}`;

    let ftTarget = parseInt(String(targetComp?.score?.displayValue ?? targetComp?.score ?? ""), 10);
    let ftOpp = parseInt(String(oppComp?.score?.displayValue ?? oppComp?.score ?? ""), 10);
    if (isNaN(ftTarget) || isNaN(ftOpp)) return null;

    let htTarget: number | undefined;
    let htOpp: number | undefined;
    let h2Target: number | undefined;
    let h2Opp: number | undefined;

    const sLower = String(appSport).toLowerCase();

    if (targetTeamRef.espnSport === "soccer") {
      const statusDetail = String(comp?.status?.type?.detail || summary?.header?.competitions?.[0]?.status?.type?.detail || "").toUpperCase();
      const wentToExtraTime = statusDetail.includes("AET") || /\bET\b/.test(statusDetail);

      // 1. Authoritative ESPN header linescores (confirmed [1H, 2H] on soccer summaries)
      const lsT: any[] = Array.isArray(targetComp?.linescores) ? targetComp.linescores : [];
      const lsO: any[] = Array.isArray(oppComp?.linescores) ? oppComp.linescores : [];
      const valsT = lsT.map((x) => parseInt(String(x?.displayValue ?? x?.value ?? ""), 10)).filter((n) => !isNaN(n) && n >= 0);
      const valsO = lsO.map((x) => parseInt(String(x?.displayValue ?? x?.value ?? ""), 10)).filter((n) => !isNaN(n) && n >= 0);

      if (valsT.length >= 2 && valsO.length >= 2) {
        if (wentToExtraTime) {
          htTarget = valsT[0];
          htOpp = valsO[0];
          h2Target = valsT[1];
          h2Opp = valsO[1];
          ftTarget = htTarget + h2Target;
          ftOpp = htOpp + h2Opp;
        } else if (valsT[0] + valsT[1] === ftTarget && valsO[0] + valsO[1] === ftOpp) {
          htTarget = valsT[0];
          htOpp = valsO[0];
          h2Target = valsT[1];
          h2Opp = valsO[1];
        }
      }

      // 2. Fallback: keyEvents / header.competitions[0].details scoring play timestamps
      if (htTarget === undefined || htOpp === undefined) {
        const keyEvents: any[] = Array.isArray(summary?.keyEvents) && summary.keyEvents.length > 0
          ? summary.keyEvents
          : Array.isArray(summary?.header?.competitions?.[0]?.details)
          ? summary.header.competitions[0].details
          : [];
        const goalEvents = keyEvents.filter((k) => k?.scoringPlay === true || k?.type?.type === "goal");

        if (goalEvents.length > 0) {
          let g1T = 0;
          let g1O = 0;
          let g2T = 0;
          let g2O = 0;
          let regValid = true;

          for (const ge of goalEvents) {
            const periodNum = typeof ge?.period?.number === "number" ? ge.period.number : undefined;
            const parsedClock = parseFootballClock(ge?.clock?.displayValue, periodNum);
            if (!parsedClock.isValidReg) {
              if (parsedClock.half === 3 && wentToExtraTime) {
                continue;
              }
              regValid = false;
              break;
            }
            const scorerTeamId = String(ge?.team?.id || "");
            const scorerTeamName = String(ge?.team?.displayName || "");
            const isTargetGoal =
              (scorerTeamId && scorerTeamId === targetTeamRef.id) ||
              teamsMatchLoosely(scorerTeamName, targetTeamRef.name);
            if (parsedClock.half === 1) {
              if (isTargetGoal) g1T += 1;
              else g1O += 1;
            } else if (parsedClock.half === 2) {
              if (isTargetGoal) g2T += 1;
              else g2O += 1;
            }
          }

          if (regValid) {
            if (wentToExtraTime) {
              ftTarget = g1T + g2T;
              ftOpp = g1O + g2O;
              htTarget = g1T;
              htOpp = g1O;
              h2Target = g2T;
              h2Opp = g2O;
            } else if (g1T + g2T === ftTarget && g1O + g2O === ftOpp) {
              htTarget = g1T;
              htOpp = g1O;
              h2Target = g2T;
              h2Opp = g2O;
            }
          }
        } else if (!wentToExtraTime && ftTarget === 0 && ftOpp === 0) {
          // Mathematically guaranteed 0-0 regulation split when FT is 0-0
          htTarget = 0;
          htOpp = 0;
          h2Target = 0;
          h2Opp = 0;
        }
      }
    } else if (sLower === "basketball" || sLower === "rugby" || sLower === "hockey") {
      const lsT: any[] = Array.isArray(targetComp?.linescores) ? targetComp.linescores : [];
      const lsO: any[] = Array.isArray(oppComp?.linescores) ? oppComp.linescores : [];
      const valsT = lsT.map((x) => parseInt(String(x?.displayValue ?? x?.value ?? ""), 10)).filter((n) => !isNaN(n) && n >= 0);
      const valsO = lsO.map((x) => parseInt(String(x?.displayValue ?? x?.value ?? ""), 10)).filter((n) => !isNaN(n) && n >= 0);

      if (sLower === "hockey" && valsT.length >= 3 && valsO.length >= 3) {
        ftTarget = valsT[0] + valsT[1] + valsT[2];
        ftOpp = valsO[0] + valsO[1] + valsO[2];
        htTarget = valsT[0]; // P1
        htOpp = valsO[0];
        h2Target = valsT[1] + valsT[2];
        h2Opp = valsO[1] + valsO[2];
      } else if (sLower === "basketball" && valsT.length >= 4 && valsO.length >= 4) {
        htTarget = valsT[0] + valsT[1];
        htOpp = valsO[0] + valsO[1];
        h2Target = valsT[2] + valsT[3];
        h2Opp = valsO[2] + valsO[3];
        ftTarget = htTarget + h2Target;
        ftOpp = htOpp + h2Opp;
      } else if (valsT.length >= 2 && valsO.length >= 2) {
        htTarget = valsT[0];
        htOpp = valsO[0];
        h2Target = valsT[1];
        h2Opp = valsO[1];
        ftTarget = htTarget + h2Target;
        ftOpp = htOpp + h2Opp;
      }
    }

    // Extract shots from boxscore when available
    let shotsOnTarget: number | undefined;
    let totalShots: number | undefined;
    const boxTeams: any[] = Array.isArray(summary?.boxscore?.teams) ? summary.boxscore.teams : [];
    const targetBox = boxTeams.find(
      (b) => String(b?.team?.id || "") === targetTeamRef.id || teamsMatchLoosely(b?.team?.displayName || "", targetTeamRef.name)
    );
    if (targetBox && Array.isArray(targetBox.statistics)) {
      const sotStat = targetBox.statistics.find((s: any) => s?.name === "shotsOnTarget" || s?.name === "shotsOnGoal");
      const totStat = targetBox.statistics.find((s: any) => s?.name === "totalShots" || s?.name === "shotsTotal");
      if (sotStat && !isNaN(Number(sotStat.displayValue))) shotsOnTarget = Number(sotStat.displayValue);
      if (totStat && !isNaN(Number(totStat.displayValue))) totalShots = Number(totStat.displayValue);
    }

    const hasHT = htTarget !== undefined && htOpp !== undefined;
    const result: "W" | "D" | "L" = ftTarget > ftOpp ? "W" : ftTarget < ftOpp ? "L" : "D";

    const match: RecentMatch = {
      date: dateIso,
      opponent: `${oppName} (${targetIsHome ? "D" : "E"})`,
      score: `${ftTarget}-${ftOpp}`,
      goalsScored: ftTarget,
      goalsConceded: ftOpp,
      result,
      isHome: targetIsHome,
      timestamp,
      MT1: hasHT ? `${htTarget}-${htOpp}` : "N/A",
      MT2: hasHT && h2Target !== undefined && h2Opp !== undefined ? `${h2Target}-${h2Opp}` : "N/A",
      targetTeam: targetTeamRef.name,
      opponentTeam: oppName,
      homeTeam: targetIsHome ? targetTeamRef.name : oppName,
      awayTeam: targetIsHome ? oppName : targetTeamRef.name,
      targetIsHome,
      targetGoalsHT: htTarget,
      opponentGoalsHT: htOpp,
      targetGoals2H: h2Target,
      opponentGoals2H: h2Opp,
      targetGoalsFT: ftTarget,
      opponentGoalsFT: ftOpp,
      competition: competitionName,
      sourceFormat: hasHT ? `HT ${htTarget}-${htOpp}, FT ${ftTarget}-${ftOpp}` : `FT ${ftTarget}-${ftOpp} (MT N/A)`,
      sourceUrl: espnLink,
      validationStatus: hasHT ? "VALID" : "HT_MISSING",
      dataStatus: hasHT ? "VALID" : "PARTIAL"
    };

    return { match, shotsOnTarget, totalShots };
  }

  private async collectTeamHistory(
    teamRef: EspnTeamRef,
    needHomeVenue: boolean,
    appSport: Sport | string
  ): Promise<{
    recent10: RecentMatch[];
    venue6: RecentMatch[];
    allCompletedTimestamps: number[];
    avgShotsOnTarget: number | null;
    avgTotalShots: number | null;
  }> {
    const currentYear = new Date().getFullYear();
    const events = await this.fetchScheduleEvents(teamRef.espnSport, teamRef.leagueSlug, teamRef.id);
    let completed = events.filter((e) => this.isCompletedValidEvent(e));

    if (completed.length < 14) {
      const prevSeason = await this.fetchScheduleEvents(teamRef.espnSport, teamRef.leagueSlug, teamRef.id, currentYear - 1);
      completed = [...completed, ...prevSeason.filter((e) => this.isCompletedValidEvent(e))];
    }

    const dedupedMap = new Map<string, any>();
    for (const ev of completed) {
      if (ev?.id && !dedupedMap.has(String(ev.id))) {
        dedupedMap.set(String(ev.id), ev);
      }
    }

    const sorted = Array.from(dedupedMap.values()).sort(
      (a, b) => (Date.parse(b?.date || "") || 0) - (Date.parse(a?.date || "") || 0)
    );

    const allCompletedTimestamps = sorted.map((e) => Date.parse(e?.date || "") || 0).filter((t) => t > 0);
    const recent10Raw = sorted.slice(0, 10);

    const venueMatchesRaw: any[] = [];
    for (const ev of sorted) {
      const competitors: any[] = ev?.competitions?.[0]?.competitors || [];
      const tComp =
        competitors.find((c) => String(c?.id || c?.team?.id) === teamRef.id) ||
        competitors.find((c) => teamsMatchLoosely(c?.team?.displayName || "", teamRef.name));
      if (!tComp) continue;
      const isHome = tComp.homeAway === "home";
      if (isHome === needHomeVenue) {
        venueMatchesRaw.push(ev);
        if (venueMatchesRaw.length >= 6) break;
      }
    }

    const eventsToSummarize = new Map<string, any>();
    [...recent10Raw, ...venueMatchesRaw].forEach((ev) => {
      if (ev?.id) eventsToSummarize.set(String(ev.id), ev);
    });

    const summaryList = Array.from(eventsToSummarize.values()).slice(0, 16);
    const summaryResults = await Promise.allSettled(
      summaryList.map(async (ev) => ({
        ev,
        summary: await this.fetchSummary(teamRef.espnSport, teamRef.leagueSlug, String(ev.id))
      }))
    );

    const parsedById = new Map<string, RecentMatch>();
    const sotValues: number[] = [];
    const totShotValues: number[] = [];

    for (const res of summaryResults) {
      if (res.status !== "fulfilled") continue;
      const built = this.buildRecentMatchFromSummary(res.value.ev, res.value.summary, teamRef, appSport);
      if (built) {
        parsedById.set(String(res.value.ev.id), built.match);
        if (typeof built.shotsOnTarget === "number") sotValues.push(built.shotsOnTarget);
        if (typeof built.totalShots === "number") totShotValues.push(built.totalShots);
      }
    }

    const recent10 = recent10Raw.map((e) => parsedById.get(String(e.id))).filter((m): m is RecentMatch => Boolean(m));
    const venue6 = venueMatchesRaw.map((e) => parsedById.get(String(e.id))).filter((m): m is RecentMatch => Boolean(m));

    return {
      recent10,
      venue6,
      allCompletedTimestamps,
      avgShotsOnTarget: sotValues.length > 0 ? Math.round((sotValues.reduce((a, b) => a + b, 0) / sotValues.length) * 100) / 100 : null,
      avgTotalShots: totShotValues.length > 0 ? Math.round((totShotValues.reduce((a, b) => a + b, 0) / totShotValues.length) * 100) / 100 : null
    };
  }

  private async collectH2H(
    homeRef: EspnTeamRef,
    awayRef: EspnTeamRef,
    appSport: Sport | string
  ): Promise<EspnH2HMatch[]> {
    const currentYear = new Date().getFullYear();
    const seasons = [currentYear, currentYear - 1, currentYear - 2];
    const [homeSchedules, awaySchedules] = await Promise.all([
      Promise.all(seasons.map((yr) => this.fetchScheduleEvents(homeRef.espnSport, homeRef.leagueSlug, homeRef.id, yr))),
      homeRef.leagueSlug !== awayRef.leagueSlug
        ? Promise.all(seasons.map((yr) => this.fetchScheduleEvents(awayRef.espnSport, awayRef.leagueSlug, awayRef.id, yr)))
        : Promise.resolve([])
    ]);

    const h2hEventsMap = new Map<string, any>();
    const nowMs = Date.now();
    const maxAgeMs = 36 * 30.4375 * 24 * 3600 * 1000;

    for (const ev of [...homeSchedules.flat(), ...awaySchedules.flat()]) {
      if (!ev?.id || !this.isCompletedValidEvent(ev)) continue;
      const competitors: any[] = ev.competitions?.[0]?.competitors || [];
      const hasHome = competitors.some(
        (c) => String(c?.id || c?.team?.id) === homeRef.id || teamsMatchLoosely(c?.team?.displayName || "", homeRef.name)
      );
      const hasAway = competitors.some(
        (c) => String(c?.id || c?.team?.id) === awayRef.id || teamsMatchLoosely(c?.team?.displayName || "", awayRef.name)
      );
      if (!hasHome || !hasAway) continue;
      const ts = Date.parse(ev.date || "") || 0;
      if (!ts || nowMs - ts > maxAgeMs) continue;
      h2hEventsMap.set(String(ev.id), ev);
    }

    const sortedH2h = Array.from(h2hEventsMap.values())
      .sort((a, b) => (Date.parse(b?.date || "") || 0) - (Date.parse(a?.date || "") || 0))
      .slice(0, 6);

    const summarized = await Promise.allSettled(
      sortedH2h.map(async (ev) => ({
        ev,
        summary: await this.fetchSummary(homeRef.espnSport, homeRef.leagueSlug, String(ev.id))
      }))
    );

    const results: EspnH2HMatch[] = [];
    for (const item of summarized) {
      if (item.status !== "fulfilled") continue;
      const built = this.buildRecentMatchFromSummary(item.value.ev, item.value.summary, homeRef, appSport);
      if (!built) continue;
      const m = built.match;
      const ts = m.timestamp || Date.now();
      const ageMonths = Math.max(0, Math.round(((nowMs - ts) / (30.4375 * 24 * 3600 * 1000)) * 10) / 10);
      const comp = item.value.ev.competitions?.[0];
      const comps: any[] = comp?.competitors || [];
      const homeComp = comps.find((c) => c.homeAway === "home");
      const awayComp = comps.find((c) => c.homeAway === "away");
      const hName = String(homeComp?.team?.displayName || m.homeTeam || homeRef.name);
      const aName = String(awayComp?.team?.displayName || m.awayTeam || awayRef.name);
      const gh = m.isHome ? m.goalsScored : m.goalsConceded;
      const ga = m.isHome ? m.goalsConceded : m.goalsScored;

      const formatH2HSplit = (splitStr: string | undefined): string | undefined => {
        if (!splitStr || splitStr === "N/A") return splitStr;
        if (m.isHome) return splitStr;
        const pts = splitStr.split("-");
        return pts.length === 2 ? `${pts[1]}-${pts[0]}` : splitStr;
      };
      const mt1HomeFirst = formatH2HSplit(m.MT1);
      const mt2HomeFirst = formatH2HSplit(m.MT2);

      results.push({
        date: m.date,
        competition: m.competition || homeRef.leagueSlug,
        venue: String(comp?.venue?.fullName || hName),
        home: hName,
        away: aName,
        score: `${gh}-${ga}`,
        mt1: mt1HomeFirst,
        mt2: mt2HomeFirst,
        homeTeam: hName,
        awayTeam: aName,
        goalsHome: gh,
        goalsAway: ga,
        MT1: mt1HomeFirst,
        MT2: mt2HomeFirst,
        ageMonths,
        sourceUrl: m.sourceUrl || ""
      });
    }

    return results;
  }

  private async fetchLeagueStandingsMap(
    espnSport: "soccer" | "basketball" | "hockey" | "rugby",
    leagueSlug: string
  ): Promise<Map<string, { rank: number; played: number; points: number; goalsFor: number; goalsAgainst: number; ppg: number }>> {
    const out = new Map<string, { rank: number; played: number; points: number; goalsFor: number; goalsAgainst: number; ppg: number }>();
    try {
      const res = await axios.get(`${this.v2Base}/${espnSport}/${leagueSlug}/standings`, { timeout: ESPN_TIMEOUT_MS });
      const groups: any[] = [];
      if (Array.isArray(res.data?.children)) {
        for (const ch of res.data.children) {
          if (Array.isArray(ch?.standings?.entries)) groups.push(ch.standings.entries);
        }
      }
      if (Array.isArray(res.data?.standings?.entries)) {
        groups.push(res.data.standings.entries);
      }

      for (const entries of groups) {
        entries.forEach((entry: any, idx: number) => {
          const teamId = String(entry?.team?.id || "");
          if (!teamId) return;
          const stats: any[] = entry?.stats || [];
          const getStat = (name: string): number | undefined => {
            const found = stats.find((s) => s?.name === name);
            if (!found) return undefined;
            const val = Number(found.value);
            return Number.isFinite(val) ? val : undefined;
          };
          const wins = getStat("wins") ?? 0;
          const losses = getStat("losses") ?? 0;
          const ties = getStat("ties") ?? getStat("otLosses") ?? 0;
          const played = getStat("gamesPlayed") ?? (wins + losses + ties);
          const rank = getStat("rank") ?? getStat("playoffSeed") ?? Number(entry?.note?.rank) ?? (idx + 1);
          const rawPoints = getStat("points");
          const points =
            espnSport === "basketball"
              ? wins * 2 + losses
              : rawPoints !== undefined
              ? rawPoints
              : wins * 3 + ties;
          const goalsFor = getStat("pointsFor") ?? 0;
          const goalsAgainst = getStat("pointsAgainst") ?? 0;
          const ppg =
            played > 0
              ? Math.round(((espnSport === "basketball" ? goalsFor : points) / played) * 100) / 100
              : 0;

          out.set(teamId, { rank, played, points, goalsFor, goalsAgainst, ppg });
        });
      }
    } catch {
      // League standings unavailable
    }
    return out;
  }

  private async fetchTeamRecord(
    teamRef: EspnTeamRef,
    standingsMap?: Map<string, { rank: number; played: number; points: number; goalsFor: number; goalsAgainst: number; ppg: number }>
  ) {
    const tableRow = standingsMap?.get(teamRef.id);
    try {
      const res = await axios.get(
        `${this.siteBase}/${teamRef.espnSport}/${teamRef.leagueSlug}/teams/${teamRef.id}`,
        { timeout: ESPN_TIMEOUT_MS }
      );
      const team = res.data?.team;
      const stats: any[] = team?.record?.items?.[0]?.stats || [];
      const getStat = (name: string): number => {
        const found = stats.find((s) => s?.name === name);
        const val = Number(found?.value);
        return Number.isFinite(val) ? val : 0;
      };
      const wins = getStat("wins");
      const losses = getStat("losses");
      const ties = getStat("ties");
      const played = tableRow?.played || getStat("gamesPlayed") || (wins + losses + ties);
      const points = tableRow?.points || getStat("points");
      const rank = tableRow?.rank || getStat("rank");
      const goalsFor = tableRow?.goalsFor || getStat("pointsFor");
      const goalsAgainst = tableRow?.goalsAgainst || getStat("pointsAgainst");
      const ppg = tableRow?.ppg || (played > 0 ? Math.round((points / played) * 100) / 100 : 0);
      const nextEvent = team?.nextEvent?.[0];
      return {
        location: String(team?.location || teamRef.name),
        rank,
        played,
        points,
        goalsFor,
        goalsAgainst,
        ppg,
        nextEventId: nextEvent?.id ? String(nextEvent.id) : undefined,
        nextEventDate: nextEvent?.date ? String(nextEvent.date) : undefined,
        nextEventName: nextEvent?.name ? String(nextEvent.name) : undefined
      };
    } catch {
      if (tableRow) {
        return {
          location: teamRef.name,
          ...tableRow,
          nextEventId: undefined,
          nextEventDate: undefined,
          nextEventName: undefined
        };
      }
      return null;
    }
  }

  private async findUpcomingEvent(homeRef: EspnTeamRef, awayRef: EspnTeamRef): Promise<{ id: string; date: string } | null> {
    try {
      const today = new Date();
      const end = new Date(today.getTime() + 7 * 24 * 3600 * 1000);
      const fmt = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
      const sbUrl = `${this.siteBase}/${homeRef.espnSport}/${homeRef.leagueSlug}/scoreboard?dates=${fmt(today)}-${fmt(end)}`;
      const res = await axios.get(sbUrl, { timeout: ESPN_TIMEOUT_MS });
      const events: any[] = res.data?.events || [];
      const match = events.find((ev) => {
        const comps: any[] = ev?.competitions?.[0]?.competitors || [];
        const hasH = comps.some((c) => String(c?.id || c?.team?.id) === homeRef.id || teamsMatchLoosely(c?.team?.displayName || "", homeRef.name));
        const hasA = comps.some((c) => String(c?.id || c?.team?.id) === awayRef.id || teamsMatchLoosely(c?.team?.displayName || "", awayRef.name));
        return hasH && hasA;
      });
      if (match?.id) {
        return { id: String(match.id), date: String(match.date || "") };
      }
    } catch {
      // Ignore scoreboard fallback miss
    }
    return null;
  }

  private async fetchCityGeoAndWeather(cityName: string, kickoffIso?: string): Promise<{
    lat?: number;
    lon?: number;
    temp?: string;
    wind?: string;
  }> {
    if (!cityName) return {};
    try {
      const geoRes = await axios.get("https://geocoding-api.open-meteo.com/v1/search", {
        params: { name: cityName, count: 1, language: "fr" },
        timeout: 4500
      });
      const place = geoRes.data?.results?.[0];
      if (!place || typeof place.latitude !== "number" || typeof place.longitude !== "number") return {};

      const weatherRes = await axios.get("https://api.open-meteo.com/v1/forecast", {
        params: {
          latitude: place.latitude,
          longitude: place.longitude,
          hourly: "temperature_2m,wind_speed_10m,precipitation",
          forecast_days: 7,
          timezone: "UTC"
        },
        timeout: 4500
      });

      const times: string[] = weatherRes.data?.hourly?.time || [];
      const temps: number[] = weatherRes.data?.hourly?.temperature_2m || [];
      const winds: number[] = weatherRes.data?.hourly?.wind_speed_10m || [];
      const rains: number[] = weatherRes.data?.hourly?.precipitation || [];

      if (times.length === 0) return { lat: place.latitude, lon: place.longitude };
      const targetHour = kickoffIso ? kickoffIso.slice(0, 13) + ":00" : times[0];
      let idx = times.indexOf(targetHour);
      if (idx < 0) idx = 0;

      const t = temps[idx];
      const w = winds[idx];
      const r = rains[idx];
      return {
        lat: place.latitude,
        lon: place.longitude,
        temp: typeof t === "number" ? `${t}°C${typeof r === "number" && r > 0 ? ` (pluie ${r}mm)` : ""}` : undefined,
        wind: typeof w === "number" ? `${w} km/h` : undefined
      };
    } catch {
      return {};
    }
  }

  async collectFullMatchBundle(
    homeTeamName: string,
    awayTeamName: string,
    sport: Sport | string
  ): Promise<EspnVerifiedBundle | null> {
    const espnSport = mapAppSportToEspn(sport);
    if (!espnSport) return null;

    const [homeRef, awayRef] = await Promise.all([
      this.searchTeam(homeTeamName, sport),
      this.searchTeam(awayTeamName, sport)
    ]);

    if (!homeRef || !awayRef) return null;

    const [homeStandingsMap, awayStandingsMap] = await Promise.all([
      this.fetchLeagueStandingsMap(homeRef.espnSport, homeRef.leagueSlug),
      awayRef.leagueSlug !== homeRef.leagueSlug
        ? this.fetchLeagueStandingsMap(awayRef.espnSport, awayRef.leagueSlug)
        : Promise.resolve(undefined)
    ]);

    const [homeHist, awayHist, h2hMatches, homeRec, awayRec, upcomingFromSb] = await Promise.all([
      this.collectTeamHistory(homeRef, true, sport),
      this.collectTeamHistory(awayRef, false, sport),
      this.collectH2H(homeRef, awayRef, sport),
      this.fetchTeamRecord(homeRef, homeStandingsMap),
      this.fetchTeamRecord(awayRef, awayStandingsMap || homeStandingsMap),
      this.findUpcomingEvent(homeRef, awayRef)
    ]);

    if (homeHist.recent10.length === 0 && awayHist.recent10.length === 0) return null;

    const upcomingId = upcomingFromSb?.id || homeRec?.nextEventId;
    const upcomingDate = upcomingFromSb?.date || homeRec?.nextEventDate;
    let upcomingSummary: any = null;
    if (upcomingId) {
      upcomingSummary = await this.fetchSummary(homeRef.espnSport, homeRef.leagueSlug, upcomingId);
    }

    const totalsOdds: TotalsOddsLine[] = [];
    const oddsSources: Array<{ name: string; url: string }> = [];
    const baseOddsUrl = upcomingId
      ? `https://www.espn.com/${webSportSlug(homeRef.espnSport, homeRef.leagueSlug)}/odds/_/gameId/${upcomingId}`
      : undefined;

    const pickcenter: any[] = Array.isArray(upcomingSummary?.pickcenter) ? upcomingSummary.pickcenter : [];
    for (const pc of pickcenter) {
      const providerName = String(pc?.provider?.name || "DraftKings").trim();
      const totalObj = pc?.total;
      const closeOverLine = parseFloat(String(totalObj?.over?.close?.line || "").replace(/[^0-9.]/g, ""));
      const closeOverOdd = americanToDecimalOdd(totalObj?.over?.close?.odds ?? pc?.overOdds);
      const closeUnderOdd = americanToDecimalOdd(totalObj?.under?.close?.odds ?? pc?.underOdds);
      const openOverOdd = americanToDecimalOdd(totalObj?.over?.open?.odds);
      const openUnderOdd = americanToDecimalOdd(totalObj?.under?.open?.odds);
      const line = Number.isFinite(closeOverLine) ? closeOverLine : Number(pc?.overUnder);

      if (Number.isFinite(line) && line > 0 && closeOverOdd && closeUnderOdd && closeOverOdd > 1.01 && closeUnderOdd > 1.01) {
        totalsOdds.push({
          period: "TR",
          scope: "common",
          line,
          overOdd: closeOverOdd,
          underOdd: closeUnderOdd,
          bookmaker: providerName,
          isAsian: Number.isInteger(line * 2) && line % 1 === 0,
          openingOverOdd: openOverOdd,
          openingUnderOdd: openUnderOdd,
          sourceUrl: pc?.link?.href || baseOddsUrl
        });
      }
    }

    if (totalsOdds.length === 0) {
      const oddsArr: any[] = Array.isArray(upcomingSummary?.odds) ? upcomingSummary.odds : [];
      for (const od of oddsArr) {
        if (!od) continue;
        const line = Number(od?.overUnder);
        const overOdd = americanToDecimalOdd(od?.overOdds);
        const underOdd = americanToDecimalOdd(od?.underOdds);
        if (Number.isFinite(line) && line > 0 && overOdd && underOdd && overOdd > 1.01 && underOdd > 1.01) {
          totalsOdds.push({
            period: "TR",
            scope: "common",
            line,
            overOdd,
            underOdd,
            bookmaker: String(od?.provider?.name || "DraftKings"),
            isAsian: line % 1 === 0,
            sourceUrl: baseOddsUrl
          });
        }
      }
    }

    if (baseOddsUrl && totalsOdds.length > 0) {
      oddsSources.push({ name: `Cotes ESPN / ${totalsOdds[0].bookmaker}`, url: baseOddsUrl });
    }

    const kickoffMs = upcomingDate ? Date.parse(upcomingDate) : Date.now();
    const lastHomeMs = homeHist.allCompletedTimestamps[0];
    const lastAwayMs = awayHist.allCompletedTimestamps[0];
    const restHoursHome =
      lastHomeMs && kickoffMs > lastHomeMs ? Math.round(((kickoffMs - lastHomeMs) / 3600000) * 10) / 10 : null;
    const restHoursAway =
      lastAwayMs && kickoffMs > lastAwayMs ? Math.round(((kickoffMs - lastAwayMs) / 3600000) * 10) / 10 : null;

    const d14 = kickoffMs - 14 * 86400000;
    const d30 = kickoffMs - 30 * 86400000;
    const games14dHome = homeHist.allCompletedTimestamps.filter((t) => t >= d14 && t < kickoffMs).length;
    const games14dAway = awayHist.allCompletedTimestamps.filter((t) => t >= d14 && t < kickoffMs).length;
    const games30dHome = homeHist.allCompletedTimestamps.filter((t) => t >= d30 && t < kickoffMs).length;
    const games30dAway = awayHist.allCompletedTimestamps.filter((t) => t >= d30 && t < kickoffMs).length;

    const venueObj = upcomingSummary?.gameInfo?.venue;
    const venueCity = String(venueObj?.address?.city || homeRec?.location || homeRef.name);
    const awayCity = String(awayRec?.location || awayRef.name);
    const [homeWeather, awayGeo] = await Promise.all([
      this.fetchCityGeoAndWeather(venueCity, upcomingDate),
      teamsMatchLoosely(venueCity, awayCity)
        ? Promise.resolve({} as { lat?: number; lon?: number })
        : this.fetchCityGeoAndWeather(awayCity)
    ]);

    const distanceKmAway =
      typeof homeWeather.lat === "number" &&
      typeof homeWeather.lon === "number" &&
      typeof awayGeo.lat === "number" &&
      typeof awayGeo.lon === "number"
        ? haversineKm(awayGeo.lat, awayGeo.lon, homeWeather.lat, homeWeather.lon)
        : teamsMatchLoosely(venueCity, awayCity)
        ? 0
        : null;

    const formatLeaders = (teamName: string) => {
      const teamBlock = (upcomingSummary?.leaders || []).find((l: any) =>
        teamsMatchLoosely(l?.team?.displayName || "", teamName)
      );
      if (!teamBlock || !Array.isArray(teamBlock.leaders)) return undefined;
      return teamBlock.leaders
        .slice(0, 3)
        .map((c: any) => {
          const top = c?.leaders?.[0];
          return top?.athlete?.displayName ? `${c.displayName}: ${top.athlete.displayName} (${top.displayValue})` : null;
        })
        .filter(Boolean)
        .join(" | ");
    };

    const upcomingMatchUrl = upcomingId
      ? `https://www.espn.com/${webSportSlug(homeRef.espnSport, homeRef.leagueSlug)}/match/_/gameId/${upcomingId}`
      : undefined;

    const collectedSources: Array<{ name: string; url: string }> = [
      ...oddsSources,
      ...(upcomingMatchUrl ? [{ name: `Fiche Match ESPN (${homeRef.name} vs ${awayRef.name})`, url: upcomingMatchUrl }] : []),
      {
        name: `Calendrier ESPN ${homeRef.name}`,
        url: `https://www.espn.com/${webSportSlug(homeRef.espnSport, homeRef.leagueSlug)}/team/results/_/id/${homeRef.id}`
      },
      {
        name: `Calendrier ESPN ${awayRef.name}`,
        url: `https://www.espn.com/${webSportSlug(awayRef.espnSport, awayRef.leagueSlug)}/team/results/_/id/${awayRef.id}`
      }
    ];

    homeHist.recent10.forEach((m) => {
      if (m.sourceUrl) collectedSources.push({ name: `ESPN: ${m.homeTeam} vs ${m.awayTeam} (${m.date})`, url: m.sourceUrl });
    });
    awayHist.recent10.forEach((m) => {
      if (m.sourceUrl) collectedSources.push({ name: `ESPN: ${m.homeTeam} vs ${m.awayTeam} (${m.date})`, url: m.sourceUrl });
    });
    if (homeWeather.temp) {
      collectedSources.push({ name: `Météo Open-Meteo (${venueCity})`, url: "https://open-meteo.com" });
    }

    const competitionTitle = String(
      upcomingSummary?.header?.league?.name || homeHist.recent10[0]?.competition || homeRef.leagueSlug
    );

    return {
      homeTeamRef: homeRef,
      awayTeamRef: awayRef,
      competition: competitionTitle,
      matchDateIso: upcomingDate ? upcomingDate.slice(0, 10) : undefined,
      upcomingEventId: upcomingId,
      upcomingEventUrl: upcomingMatchUrl,
      recentMatches: {
        home: homeHist.recent10,
        away: awayHist.recent10
      },
      venueMatches: {
        home: homeHist.venue6,
        away: awayHist.venue6
      },
      h2hMatches,
      totalsOdds,
      standings: {
        home: {
          rank: homeRec?.rank || 0,
          played: homeRec?.played || 0,
          points: homeRec?.points || 0,
          goalsFor: homeRec?.goalsFor || 0,
          goalsAgainst: homeRec?.goalsAgainst || 0,
          ppg: homeRec?.ppg || 0
        },
        away: {
          rank: awayRec?.rank || 0,
          played: awayRec?.played || 0,
          points: awayRec?.points || 0,
          goalsFor: awayRec?.goalsFor || 0,
          goalsAgainst: awayRec?.goalsAgainst || 0,
          ppg: awayRec?.ppg || 0
        }
      },
      quantifiedContext: {
        restHoursHome,
        restHoursAway,
        games14dHome,
        games14dAway,
        games30dHome,
        games30dAway,
        distanceKmAway,
        rankHome: homeRec?.rank || null,
        rankAway: awayRec?.rank || null,
        ppgHome: homeRec?.ppg ?? null,
        ppgAway: awayRec?.ppg ?? null,
        weatherTemp: homeWeather.temp,
        weatherWind: homeWeather.wind,
        shotsOnTargetAvgHome: homeHist.avgShotsOnTarget,
        shotsOnTargetAvgAway: awayHist.avgShotsOnTarget,
        totalShotsAvgHome: homeHist.avgTotalShots,
        totalShotsAvgAway: awayHist.avgTotalShots,
        leadersSummaryHome: formatLeaders(homeRef.name),
        leadersSummaryAway: formatLeaders(awayRef.name),
        venueName: venueObj?.fullName ? `${venueObj.fullName} (${venueCity})` : venueCity
      },
      sources: collectedSources
    };
  }

  /**
   * Deterministic match outcome settlement via ESPN official schedules & boxscores.
   * Evaluates Totals-Only (Over/Under) across TR, 1MT/P1, 2MT and common/team scopes.
   */
  async settleBetFromEspn(params: {
    matchName: string;
    sport: Sport | string;
    prediction: string;
    timestamp?: number;
  }): Promise<{
    settled: boolean;
    status: "won" | "lost" | "pending";
    score?: string;
    closingOdd?: number;
    source?: string;
    sourceUrl?: string;
    reason?: string;
  }> {
    const parts = String(params.matchName || "").split(/\s+vs\s+/i);
    if (parts.length < 2) {
      return { settled: false, status: "pending", reason: "Nom de match invalide" };
    }
    const homeQuery = parts[0].trim();
    const awayQuery = parts[1].trim();
    const sport = params.sport || "football";

    const [homeRef, awayRef] = await Promise.all([
      this.searchTeam(homeQuery, sport),
      this.searchTeam(awayQuery, sport)
    ]);
    const primaryRef = homeRef || awayRef;
    if (!primaryRef) {
      return { settled: false, status: "pending", reason: "Équipes introuvables sur ESPN" };
    }
    const oppQuery = primaryRef === homeRef ? awayQuery : homeQuery;

    const currentYear = new Date().getFullYear();
    const events = await this.fetchScheduleEvents(primaryRef.espnSport, primaryRef.leagueSlug, primaryRef.id);
    const prevEvents = events.length < 15
      ? await this.fetchScheduleEvents(primaryRef.espnSport, primaryRef.leagueSlug, primaryRef.id, currentYear - 1)
      : [];
    const allCompleted = [...events, ...prevEvents].filter((e) => this.isCompletedValidEvent(e));

    const targetTs = Number(params.timestamp) || Date.now();
    const matching = allCompleted.filter((ev) => {
      const comps: any[] = ev?.competitions?.[0]?.competitors || [];
      return comps.some((c) => teamsMatchLoosely(c?.team?.displayName || c?.team?.shortDisplayName || "", oppQuery));
    });
    if (matching.length === 0) {
      return { settled: false, status: "pending", reason: "Match terminé non trouvé dans le calendrier ESPN" };
    }

    // Pick event closest in time to bet placement (or most recent within 21 days)
    matching.sort((a, b) => {
      const da = Math.abs((Date.parse(a?.date || "") || 0) - targetTs);
      const db = Math.abs((Date.parse(b?.date || "") || 0) - targetTs);
      return da - db;
    });
    const bestEvent = matching[0];
    const eventTs = Date.parse(bestEvent?.date || "") || 0;
    if (Math.abs(eventTs - targetTs) > 25 * 86400000 && eventTs < targetTs - 7 * 86400000) {
      return { settled: false, status: "pending", reason: "Événement ESPN antérieur au pari" };
    }

    const summary = await this.fetchSummary(primaryRef.espnSport, primaryRef.leagueSlug, String(bestEvent.id));
    const parsed = this.buildRecentMatchFromSummary(bestEvent, summary, primaryRef, sport);
    if (!parsed) {
      return { settled: false, status: "pending", reason: "Score officiel ESPN non parsable" };
    }

    const m = parsed.match;
    const isTargetHomeSide = m.targetIsHome === true;
    const ftHome = isTargetHomeSide ? (m.targetGoalsFT ?? m.goalsScored) : (m.opponentGoalsFT ?? m.goalsConceded);
    const ftAway = isTargetHomeSide ? (m.opponentGoalsFT ?? m.goalsConceded) : (m.targetGoalsFT ?? m.goalsScored);
    const htHome = m.targetGoalsHT !== undefined && m.opponentGoalsHT !== undefined
      ? (isTargetHomeSide ? m.targetGoalsHT : m.opponentGoalsHT)
      : undefined;
    const htAway = m.targetGoalsHT !== undefined && m.opponentGoalsHT !== undefined
      ? (isTargetHomeSide ? m.opponentGoalsHT : m.targetGoalsHT)
      : undefined;
    const h2Home = m.targetGoals2H !== undefined && m.opponentGoals2H !== undefined
      ? (isTargetHomeSide ? m.targetGoals2H : m.opponentGoals2H)
      : undefined;
    const h2Away = m.targetGoals2H !== undefined && m.opponentGoals2H !== undefined
      ? (isTargetHomeSide ? m.opponentGoals2H : m.targetGoals2H)
      : undefined;

    const predLower = String(params.prediction || "").toLowerCase();
    const isOver = /\b(over|plus de)\b/i.test(predLower);
    const isUnder = /\b(under|moins de)\b/i.test(predLower);
    const lineMatch = predLower.match(/(?:plus de|moins de|over|under)\s*(\d+(?:[.,]\d+)?)/i) || predLower.match(/(\d+\.\d+)/);
    const line = lineMatch ? parseFloat(lineMatch[1].replace(",", ".")) : NaN;

    if ((!isOver && !isUnder) || !Number.isFinite(line)) {
      return { settled: false, status: "pending", reason: "Type de pari Over/Under non reconnu" };
    }

    const is1MT = /\b(1mt|mt1|p1|s1)\b/i.test(predLower);
    const is2MT = /\b(2mt|mt2|s2)\b/i.test(predLower);

    const isHomeScope = teamsMatchLoosely(predLower, homeQuery) && !predLower.includes("total match");
    const isAwayScope = teamsMatchLoosely(predLower, awayQuery) && !predLower.includes("total match");

    let homeScorePeriod: number | undefined = ftHome;
    let awayScorePeriod: number | undefined = ftAway;
    if (is1MT) {
      if (htHome === undefined || htAway === undefined) {
        return { settled: false, status: "pending", reason: "Score MT1 indisponible sur ESPN" };
      }
      homeScorePeriod = htHome;
      awayScorePeriod = htAway;
    } else if (is2MT) {
      if (h2Home === undefined || h2Away === undefined) {
        return { settled: false, status: "pending", reason: "Score MT2 indisponible sur ESPN" };
      }
      homeScorePeriod = h2Home;
      awayScorePeriod = h2Away;
    }

    const totalMeasured = isHomeScope
      ? homeScorePeriod
      : isAwayScope
      ? awayScorePeriod
      : homeScorePeriod + awayScorePeriod;

    const won = isOver ? totalMeasured > line : totalMeasured < line;
    const scoreDisplay = htHome !== undefined && htAway !== undefined
      ? `${ftHome}-${ftAway} (MT ${htHome}-${htAway})`
      : `${ftHome}-${ftAway}`;

    // Extract closing odds for CLV if ESPN pickcenter stored it
    let closingOdd: number | undefined;
    const pc = Array.isArray(summary?.pickcenter) ? summary.pickcenter[0] : null;
    if (pc?.total) {
      closingOdd = isOver
        ? americanToDecimalOdd(pc.total?.over?.close?.odds ?? pc?.overOdds)
        : americanToDecimalOdd(pc.total?.under?.close?.odds ?? pc?.underOdds);
    }

    return {
      settled: true,
      status: won ? "won" : "lost",
      score: scoreDisplay,
      closingOdd,
      source: "ESPN Officiel",
      sourceUrl: m.sourceUrl,
      reason: `Total mesuré: ${totalMeasured} vs ligne ${line} (${scoreDisplay})`
    };
  }
}

export async function getEspnUpcomingScoreboardFixtures(sport: Sport | string, dateFrom?: string, dateTo?: string) {
  const espnSport = mapAppSportToEspn(sport);
  if (!espnSport) return [];

  const leaguesBySport: Record<string, string[]> = {
    soccer: ["ita.1", "eng.1", "esp.1", "fra.1", "ger.1", "uefa.champions", "uefa.europa"],
    basketball: ["nba", "mens-college-basketball"],
    hockey: ["nhl"],
    rugby: ["270559"]
  };

  const leagues = leaguesBySport[espnSport] || [];
  const startIso = dateFrom || new Date().toISOString().slice(0, 10);
  const endIso = dateTo || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const startStr = startIso.replace(/-/g, "");
  const endStr = endIso.replace(/-/g, "");
  const base = "https://site.api.espn.com/apis/site/v2/sports";

  const settled = await Promise.allSettled(
    leagues.map((lg) =>
      axios.get(`${base}/${espnSport}/${lg}/scoreboard?dates=${startStr}-${endStr}`, { timeout: 6000 })
    )
  );

  const items: Array<{
    id: string;
    sport: string;
    homeTeam: string;
    awayTeam: string;
    competition: string;
    date: string;
    time?: string;
    totalsLine?: number;
    overOdd?: number;
    underOdd?: number;
    bookmaker?: string;
    sourceUrl?: string;
  }> = [];

  for (const res of settled) {
    if (res.status !== "fulfilled") continue;
    const events: any[] = res.value.data?.events || [];
    const leagueTitle = res.value.data?.leagues?.[0]?.name || espnSport;
    for (const ev of events) {
      const comp = ev?.competitions?.[0];
      if (!comp || comp?.status?.type?.completed) continue;
      const statusStr = String(comp?.status?.type?.name || comp?.status?.type?.description || "").toLowerCase();
      if (/cancel|postpon|abandon|suspend/.test(statusStr)) continue;

      const dateIso = String(ev.date || "").slice(0, 10);
      if (dateIso && (dateIso < startIso || dateIso > endIso)) continue;

      const comps: any[] = comp.competitors || [];
      const home = comps.find((c) => c.homeAway === "home");
      const away = comps.find((c) => c.homeAway === "away");
      if (!home?.team?.displayName || !away?.team?.displayName) continue;

      const oddsArr: any[] = Array.isArray(comp.odds) ? comp.odds.filter(Boolean) : [];
      const firstOdds = oddsArr.find((o) => Number(o?.overUnder) > 0 && o?.overOdds && o?.underOdds);
      const overOdd = firstOdds ? americanToDecimalOdd(firstOdds.overOdds) : undefined;
      const underOdd = firstOdds ? americanToDecimalOdd(firstOdds.underOdds) : undefined;

      items.push({
        id: `espn-${ev.id}`,
        sport: String(sport),
        homeTeam: String(home.team.displayName),
        awayTeam: String(away.team.displayName),
        competition: String(ev?.league?.name || leagueTitle),
        date: dateIso,
        time: ev.date ? String(ev.date).slice(11, 16) : undefined,
        totalsLine: firstOdds ? Number(firstOdds.overUnder) : undefined,
        overOdd,
        underOdd,
        bookmaker: firstOdds?.provider?.name ? String(firstOdds.provider.name) : undefined,
        sourceUrl: `https://www.espn.com/${espnSport === "soccer" ? "soccer" : espnSport === "hockey" ? "nhl" : "nba"}/match/_/gameId/${ev.id}`
      });
    }
  }

  return items;
}
