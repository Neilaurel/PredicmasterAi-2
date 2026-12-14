import axios from "axios";
import * as cheerio from "cheerio";
import dns from "node:dns/promises";
import net from "node:net";
import { EspnPublicClient, getEspnUpcomingScoreboardFixtures, EspnVerifiedBundle } from "./espnClient";

export function sanitizeErrorMessage(msg: unknown): string {
  return String(msg || "Erreur réseau externe")
    .replace(/([?&](?:apiKey|api_key|key|token|access_token)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._\-+/=]+/gi, "$1[REDACTED]");
}

// Key resolution helpers targeting user's exact secret names: FOOTBALL_DATA_ORG, API_FOOTBALL_COM, THE_ODDS_API
export function getFootballDataOrgKey(): string | null {
  return process.env.FOOTBALL_DATA_ORG ||
    process.env.footballDataOrg ||
    process.env.FOOTBALL_DATA_API_KEY ||
    process.env.FOOTBALL_DATA_KEY ||
    null;
}

export function getApiFootballKey(): string | null {
  return process.env.API_FOOTBALL_COM ||
    process.env.apiFootballCom ||
    process.env.API_FOOTBALL_KEY ||
    process.env.API_SPORTS_KEY ||
    process.env.RAPIDAPI_KEY ||
    null;
}

export function getTheOddsApiKey(): string | null {
  return process.env.THE_ODDS_API ||
    process.env.theOddsApi ||
    process.env.THE_ODDS_API_KEY ||
    process.env.ODDS_API_KEY ||
    null;
}

export interface SportsApisStatus {
  footballDataOrg: { configured: boolean; message: string };
  apiFootballCom: { configured: boolean; message: string };
  theOddsApi: { configured: boolean; message: string };
}

export function getSportsApisStatus(): SportsApisStatus {
  const fdKey = getFootballDataOrgKey();
  const afKey = getApiFootballKey();
  const oddsKey = getTheOddsApiKey();

  return {
    footballDataOrg: {
      configured: Boolean(fdKey && fdKey !== "DISABLED"),
      message: fdKey ? "Clé Football-Data.org configurée" : "Clé non fournie (optionnelle)"
    },
    apiFootballCom: {
      configured: Boolean(afKey && afKey !== "DISABLED"),
      message: afKey ? "Clé API-Football configurée" : "Clé non fournie (optionnelle)"
    },
    theOddsApi: {
      configured: Boolean(oddsKey && oddsKey !== "DISABLED"),
      message: oddsKey ? "Clé The Odds API configurée" : "Clé non fournie (optionnelle)"
    }
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. FOOTBALL-DATA.ORG CLIENT
// ══════════════════════════════════════════════════════════════════════════════
export class FootballDataOrgClient {
  private baseUrl = "https://api.football-data.org/v4";

  private getClient() {
    const key = getFootballDataOrgKey();
    if (!key) throw new Error("Clé API footballDataOrg non configurée dans les variables d'environnement.");
    return axios.create({
      baseURL: this.baseUrl,
      headers: { "X-Auth-Token": key },
      timeout: 10000
    });
  }

  async getCompetitions() {
    const client = this.getClient();
    const res = await client.get("/competitions");
    return res.data;
  }

  async getStandings(competitionCode: string) {
    const client = this.getClient();
    const res = await client.get(`/competitions/${competitionCode}/standings`);
    return res.data;
  }

  async getTeamMatches(teamId: number | string, limit = 10) {
    const client = this.getClient();
    const res = await client.get(`/teams/${teamId}/matches?status=FINISHED&limit=${limit}`);
    return res.data;
  }

  async searchTeam(name: string) {
    const client = this.getClient();
    const res = await client.get(`/teams?name=${encodeURIComponent(name)}`);
    return res.data;
  }

  async getUpcomingMatches(dateFrom?: string, dateTo?: string) {
    const client = this.getClient();
    const params = new URLSearchParams();
    if (dateFrom) params.append("dateFrom", dateFrom);
    if (dateTo) params.append("dateTo", dateTo);
    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await client.get(`/matches${query}`);
    return res.data?.matches || [];
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. API-FOOTBALL (API-SPORTS.IO) CLIENT
// ══════════════════════════════════════════════════════════════════════════════
export class ApiFootballClient {
  private baseUrl = "https://v3.football.api-sports.io";

  private getClient() {
    const key = getApiFootballKey();
    if (!key) throw new Error("Clé API apiFootballCom non configurée dans les variables d'environnement.");
    return axios.create({
      baseURL: this.baseUrl,
      headers: {
        "x-apisports-key": key
      },
      timeout: 10000
    });
  }

  async searchTeam(teamName: string) {
    const client = this.getClient();
    const res = await client.get(`/teams?search=${encodeURIComponent(teamName)}`);
    return res.data?.response || [];
  }

  async getLastTeamFixtures(teamId: number, last = 10) {
    const client = this.getClient();
    const res = await client.get(`/fixtures?team=${teamId}&last=${last}&status=FT-AET-PEN`);
    return res.data?.response || [];
  }

  async getHeadToHead(team1Id: number, team2Id: number, last = 10) {
    const client = this.getClient();
    const res = await client.get(`/fixtures/headtohead?h2h=${team1Id}-${team2Id}&last=${last}`);
    return res.data?.response || [];
  }

  async getInjuries(teamId?: number, fixtureId?: number) {
    const client = this.getClient();
    const params = new URLSearchParams();
    if (teamId) params.append("team", teamId.toString());
    if (fixtureId) params.append("fixture", fixtureId.toString());
    const res = await client.get(`/injuries?${params.toString()}`);
    return res.data?.response || [];
  }

  async getOdds(fixtureId: number) {
    const client = this.getClient();
    const res = await client.get(`/odds?fixture=${fixtureId}`);
    return res.data?.response || [];
  }

  async getStandings(leagueId: number, season: number = new Date().getFullYear()) {
    const client = this.getClient();
    const res = await client.get(`/standings?league=${leagueId}&season=${season}`);
    return res.data?.response || [];
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// 3. THE ODDS API CLIENT
// ══════════════════════════════════════════════════════════════════════════════
export class TheOddsApiClient {
  private baseUrl = "https://api.the-odds-api.com/v4";

  private getKey() {
    const key = getTheOddsApiKey();
    if (!key) throw new Error("Clé API theOddsApi non configurée dans les variables d'environnement.");
    return key;
  }

  async getSports() {
    const key = this.getKey();
    const res = await axios.get(`${this.baseUrl}/sports?apiKey=${key}`, { timeout: 10000 });
    return res.data;
  }

  async getOddsForSport(sportKey = "soccer_epl", regions = "eu", markets = "h2h,totals") {
    const key = this.getKey();
    const res = await axios.get(
      `${this.baseUrl}/sports/${sportKey}/odds?apiKey=${key}&regions=${regions}&markets=${markets}&oddsFormat=decimal`,
      { timeout: 10000 }
    );
    return res.data;
  }

  async getUpcomingTotalsFixtures(sport = "football", dateFrom?: string, dateTo?: string) {
    const sportKeysMap: Record<string, string[]> = {
      football: ["soccer_epl", "soccer_france_ligue_one", "soccer_spain_la_liga", "soccer_italy_serie_a", "soccer_germany_bundesliga", "soccer_uefa_champs_league"],
      hockey: ["icehockey_nhl"],
      basketball: ["basketball_nba", "basketball_euroleague"],
      handball: [],
      rugby: ["rugbyunion_six_nations", "rugbyunion_premiership"],
      tennis: ["tennis_atp_french_open", "tennis_atp_us_open", "tennis_atp_wimbledon", "tennis_wta_french_open"]
    };
    const keys = sportKeysMap[sport] || sportKeysMap.football;
    const fixtures: UpcomingFixtureData[] = [];

    for (const key of keys.slice(0, 4)) {
      try {
        const events = await this.getOddsForSport(key, "eu", "totals");
        if (!Array.isArray(events)) continue;
        for (const ev of events) {
          const commence = typeof ev.commence_time === "string" ? ev.commence_time : "";
          const dateOnly = commence.slice(0, 10);
          if (dateFrom && dateOnly && dateOnly < dateFrom) continue;
          if (dateTo && dateOnly && dateOnly > dateTo) continue;

          const bookmakers: any[] = Array.isArray(ev.bookmakers) ? ev.bookmakers : [];
          const sortedBooks = [...bookmakers].sort((a, b) => {
            const rank = (k: string) => (k === "pinnacle" ? 0 : k === "betfair_ex_eu" ? 1 : k === "unibet_eu" ? 2 : 3);
            return rank(a?.key || "") - rank(b?.key || "");
          });

          let totalsLine: number | undefined;
          let overOdd: number | undefined;
          let underOdd: number | undefined;
          let bookmakerName: string | undefined;

          for (const bm of sortedBooks) {
            const totalsMarket = (bm.markets || []).find((m: any) => m.key === "totals");
            const outcomes: any[] = totalsMarket?.outcomes || [];
            const over = outcomes.find((o: any) => String(o.name).toLowerCase() === "over");
            const under = outcomes.find((o: any) => String(o.name).toLowerCase() === "under" && (over ? o.point === over.point : true));
            if (over && under && typeof over.price === "number" && typeof under.price === "number" && typeof over.point === "number") {
              totalsLine = over.point;
              overOdd = over.price;
              underOdd = under.price;
              bookmakerName = bm.title || bm.key;
              break;
            }
          }

          fixtures.push({
            id: `odds-${ev.id || `${ev.home_team}-${ev.away_team}-${dateOnly}`}`,
            sport,
            homeTeam: ev.home_team,
            awayTeam: ev.away_team,
            competition: ev.sport_title || key,
            date: dateOnly || new Date().toISOString().slice(0, 10),
            time: commence ? commence.slice(11, 16) : undefined,
            totalsLine,
            overOdd,
            underOdd,
            bookmaker: bookmakerName,
            sourceUrl: "https://the-odds-api.com"
          });
        }
      } catch {
        // Ignore unavailable sport keys
      }
    }
    return fixtures;
  }

  async findOddsForMatch(homeTeam: string, awayTeam: string, sportKey?: string, appSport?: string) {
    this.getKey();
    const sportKeysByAppSport: Record<string, string[]> = {
      football: [
        "soccer_epl",
        "soccer_france_ligue_one",
        "soccer_germany_bundesliga",
        "soccer_italy_serie_a",
        "soccer_spain_la_liga",
        "soccer_uefa_champs_league",
        "soccer_uefa_europa_league"
      ],
      hockey: ["icehockey_nhl"],
      basketball: ["basketball_nba", "basketball_euroleague"],
      rugby: ["rugbyunion_six_nations", "rugbyunion_premiership"],
      tennis: ["tennis_atp_french_open", "tennis_atp_us_open", "tennis_atp_wimbledon", "tennis_wta_french_open"]
    };
    const appKey = String(appSport || "").toLowerCase();
    const sportsList = sportKey
      ? [sportKey]
      : (sportKeysByAppSport[appKey] || [
          ...sportKeysByAppSport.football,
          ...sportKeysByAppSport.hockey,
          ...sportKeysByAppSport.basketball
        ]);

    const norm = (s: string) =>
      String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\b(fc|cf|ac|as|sc|ss|ssc|us|ud|rc|cd|ca|bk|hc|bc)\b/gi, " ")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const matchesTeam = (a: string, b: string) => {
      const na = norm(a);
      const nb = norm(b);
      if (!na || !nb) return false;
      if (na === nb) return true;
      const ta = na.split(" ").filter((t) => t.length >= 2);
      const tb = nb.split(" ").filter((t) => t.length >= 2);
      return (ta.length > 0 && tb.length > 0) && (tb.every((t) => ta.includes(t)) || ta.every((t) => tb.includes(t)));
    };

    for (const sport of sportsList) {
      try {
        const events = await this.getOddsForSport(sport, "eu", "totals");
        if (!Array.isArray(events)) continue;

        const match = events.find((e: any) =>
          matchesTeam(e.home_team || "", homeTeam) && matchesTeam(e.away_team || "", awayTeam)
        );

        if (match) {
          return { sport, match };
        }
      } catch {
        // Continue searching other sports keys
      }
    }
    return null;
  }
}

export interface UpcomingFixtureData {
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
}

const mapSportToTheSportsDb = (sport: string): string => {
  const s = sport.toLowerCase();
  if (s.includes("hockey")) return "Ice Hockey";
  if (s.includes("basket")) return "Basketball";
  if (s.includes("hand")) return "Handball";
  if (s.includes("rugby")) return "Rugby";
  if (s.includes("tennis")) return "Tennis";
  return "Soccer";
};

// ══════════════════════════════════════════════════════════════════════════════
// 4. THESPORTSDB PUBLIC CLIENT (OPEN SOURCE, NO API KEY REQUIRED)
// ══════════════════════════════════════════════════════════════════════════════
export class TheSportsDbPublicClient {
  private baseUrl = "https://www.thesportsdb.com/api/v1/json/123";

  async getEventsByDay(dateIso: string, sport = "football"): Promise<UpcomingFixtureData[]> {
    try {
      const tsdbSport = mapSportToTheSportsDb(sport);
      const res = await axios.get(
        `${this.baseUrl}/eventsday.php?d=${encodeURIComponent(dateIso)}&s=${encodeURIComponent(tsdbSport)}`,
        { timeout: 6000 }
      );
      const events: any[] = res.data?.events || [];
      return events
        .filter((ev: any) => {
          const league = String(ev.strLeague || "").toLowerCase();
          const eventTitle = String(ev.strEvent || "").toLowerCase();
          const status = String(ev.strStatus || "").toLowerCase();
          if (league.includes("friendly") || league.includes("amical") || eventTitle.includes("u21") || eventTitle.includes("u19")) {
            return false;
          }
          if (/cancel|postpon|abandon|finish|ft|aet/.test(status)) return false;
          return Boolean(ev.strHomeTeam && ev.strAwayTeam);
        })
        .slice(0, 20)
        .map((ev: any) => ({
          id: `tsdb-${ev.idEvent || `${ev.strHomeTeam}-${ev.strAwayTeam}-${dateIso}`}`,
          sport,
          homeTeam: ev.strHomeTeam,
          awayTeam: ev.strAwayTeam,
          competition: ev.strLeague || tsdbSport,
          date: ev.dateEvent || dateIso,
          time: ev.strTime ? String(ev.strTime).slice(0, 5) : undefined,
          sourceUrl: ev.idEvent ? `https://www.thesportsdb.com/event/${ev.idEvent}` : "https://www.thesportsdb.com"
        }));
    } catch {
      return [];
    }
  }

  async searchTeamAndRecentEvents(teamName: string, sport: string = "football") {
    try {
      const searchRes = await axios.get(`${this.baseUrl}/searchteams.php?t=${encodeURIComponent(teamName)}`, { timeout: 6000 });
      const teams: any[] = searchRes.data?.teams || [];
      if (teams.length === 0) return null;

      const targetSport = mapSportToTheSportsDb(sport).toLowerCase();
      const norm = (s: string) =>
        String(s || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/\b(fc|cf|ac|as|sc|ss|ssc|us|ud|rc|cd|ca|bk|hc|bc)\b/gi, " ")
          .replace(/[^a-z0-9\s]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      const qNorm = norm(teamName);

      const candidates = teams.filter((t) => (t.strSport || "").toLowerCase() === targetSport);
      const pool = candidates.length > 0 ? candidates : teams;
      pool.sort((a, b) => {
        const aGender = (a.strGender || "Male").toLowerCase() !== "female" ? 1 : 0;
        const bGender = (b.strGender || "Male").toLowerCase() !== "female" ? 1 : 0;
        if (aGender !== bGender) return bGender - aGender;
        const aExact = norm(a.strTeam || "") === qNorm ? 1 : 0;
        const bExact = norm(b.strTeam || "") === qNorm ? 1 : 0;
        return bExact - aExact;
      });
      const team = pool[0];

      if (!team?.idTeam) return null;

      const lastRes = await axios.get(`${this.baseUrl}/eventslast.php?id=${team.idTeam}`, { timeout: 6000 });
      const rawEvents: any[] = lastRes.data?.results || [];
      const todayIso = new Date().toISOString().slice(0, 10);
      const officialEvents = rawEvents.filter((ev: any) => {
        const league = String(ev.strLeague || "").toLowerCase();
        const title = String(ev.strEvent || "").toLowerCase();
        const status = String(ev.strStatus || "").toLowerCase();
        if (league.includes("friendly") || league.includes("amical") || /\bu(18|19|20|21|23)\b/.test(title)) return false;
        if (/cancel|postpon|abandon|suspend/.test(status)) return false;
        if (ev.dateEvent && String(ev.dateEvent) > todayIso) return false;
        const hs = ev.intHomeScore;
        const as = ev.intAwayScore;
        return hs !== null && hs !== undefined && hs !== "" && as !== null && as !== undefined && as !== "" && !isNaN(Number(hs)) && !isNaN(Number(as));
      });

      return {
        idTeam: team.idTeam,
        name: team.strTeam,
        league: team.strLeague,
        recentEvents: officialEvents.slice(0, 10).map((ev: any) => ({
          idEvent: ev.idEvent,
          date: ev.dateEvent,
          league: ev.strLeague,
          homeTeam: ev.strHomeTeam,
          awayTeam: ev.strAwayTeam,
          homeScore: Number(ev.intHomeScore),
          awayScore: Number(ev.intAwayScore),
          status: ev.strStatus,
          sourceUrl: ev.idEvent ? `https://www.thesportsdb.com/event/${ev.idEvent}` : "https://www.thesportsdb.com"
        }))
      };
    } catch {
      return null;
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// 5. CHEERIO + SAFE FETCH HTML PARSING UTILITY (DNS & REDIRECT SSRF-PROTECTED)
// ══════════════════════════════════════════════════════════════════════════════
function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && parts[2] === 0) return true;
  if (a === 192 && b === 0 && parts[2] === 2) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

export function isPublicIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) {
    return !isPrivateOrReservedIpv4(ip);
  }
  if (ipVersion === 6) {
    if (ip === "::" || ip === "::1") return false;
    if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:") || ip.startsWith("ff")) {
      return false;
    }
    if (ip.startsWith("::ffff:")) {
      const mapped = ip.slice(7);
      if (net.isIP(mapped) === 4) return !isPrivateOrReservedIpv4(mapped);
      return false;
    }
    return true;
  }
  return false;
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "::" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".arpa") ||
      /^\d+$/.test(host) ||
      /^0x[0-9a-f]+$/i.test(host) ||
      /^0[0-7]+\./.test(host)
    ) {
      return false;
    }
    if (net.isIP(host)) {
      return isPublicIpAddress(host);
    }
    if (
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:") ||
      host.startsWith("::ffff:") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function assertSafePublicUrlWithDns(rawUrl: string): Promise<URL> {
  if (!isSafePublicHttpUrl(rawUrl)) {
    throw new Error("URL non autorisée ou invalide pour la requête sécurisée.");
  }
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (net.isIP(host)) {
    if (!isPublicIpAddress(host)) {
      throw new Error("Adresse IP privée ou réservée bloquée.");
    }
    return parsed;
  }
  let records: Array<{ address: string }> = [];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("Résolution DNS impossible pour l'hôte cible.");
  }
  if (!records || records.length === 0) {
    throw new Error("Aucune adresse IP publique résolue pour cet hôte.");
  }
  for (const rec of records) {
    if (!isPublicIpAddress(rec.address)) {
      throw new Error("L'hôte cible pointe vers une adresse réseau interne bloquée.");
    }
  }
  return parsed;
}

export interface SafeFetchResult {
  finalUrl: string;
  status: number;
  contentType: string;
  bodyText: string;
}

export async function safeFetchPublicUrl(
  rawUrl: string,
  options: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    maxRedirects?: number;
    maxBytes?: number;
  } = {}
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxRedirects = options.maxRedirects ?? 4;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafePublicUrlWithDns(currentUrl);
    const response = await fetch(currentUrl, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
        "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
        ...(options.headers || {})
      },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`Redirection HTTP ${response.status} sans destination.`);
      }
      if (hop === maxRedirects) {
        throw new Error("Trop de redirections HTTP successives.");
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Le serveur distant a retourné le statut HTTP ${response.status}.`);
    }

    const contentLength = Number(response.headers.get("content-length") || "0");
    if (contentLength > maxBytes) {
      throw new Error("Réponse distante trop volumineuse.");
    }

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > maxBytes) {
      throw new Error("Contenu distant supérieur à la limite autorisée.");
    }

    const bodyText = new TextDecoder("utf-8", { fatal: false }).decode(arrayBuf);
    return {
      finalUrl: response.url || currentUrl,
      status: response.status,
      contentType: String(response.headers.get("content-type") || "").toLowerCase(),
      bodyText
    };
  }

  throw new Error("Impossible d'atteindre l'URL cible après redirections.");
}

export async function scrapeHtmlTables(url: string, selector?: string) {
  if (!isSafePublicHttpUrl(url)) {
    throw new Error("URL non autorisée ou invalide pour le scraping sécurisé.");
  }
  try {
    const fetched = await safeFetchPublicUrl(url, { timeoutMs: 8000, maxRedirects: 4, maxBytes: 2 * 1024 * 1024 });
    const finalUrl = fetched.finalUrl;
    const rawHtml = fetched.bodyText;
    // Unwrap HTML-commented tables (e.g. FBref / Sports-Reference hide secondary tables inside <!-- ... -->)
    const unwrappedHtml = rawHtml.replace(/<!--([\s\S]*?<table[\s\S]*?<\/table>[\s\S]*?)-->/gi, "$1");
    const $ = cheerio.load(unwrappedHtml);

    // Extract JSON-LD & __NEXT_DATA__ BEFORE removing <script> tags
    const structuredJson: any[] = [];
    $('script[type="application/ld+json"]').each((_, el) => {
      const txt = $(el).html()?.trim();
      if (!txt) return;
      try {
        structuredJson.push(JSON.parse(txt));
      } catch {
        // Ignore malformed JSON-LD
      }
    });
    const nextDataText = $('script#__NEXT_DATA__').html()?.trim();
    let nextDataPreview: string | undefined;
    if (nextDataText && nextDataText.length > 10) {
      nextDataPreview = nextDataText.slice(0, 3500);
    }

    $("script, style, svg, noscript, iframe, nav, footer").remove();

    const tablesData: any[] = [];
    const targetSelector = selector || "table";

    $(targetSelector).each((i, table) => {
      const headers: string[] = [];
      $(table).find("thead tr th, tr th").each((_, th) => {
        headers.push($(th).text().trim());
      });

      const rows: string[][] = [];
      $(table).find("tbody tr, tr").each((_, tr) => {
        const row: string[] = [];
        $(tr).find("td, th[scope='row']").each((_, td) => {
          row.push($(td).text().trim().replace(/\s+/g, " "));
        });
        if (row.length > 0) {
          rows.push(row);
        }
      });

      if (rows.length > 0) {
        tablesData.push({ tableIndex: i, headers, rowsCount: rows.length, rows: rows.slice(0, 25) });
      }
    });

    const bodyText = $("body").text().replace(/\s+/g, " ").trim();
    const goalSnippetMatches = bodyText.match(/(?:HT|MT|Half[- ]Time|Mi-temps|45\+?['\d]*|90\+?['\d]*|\b\d{1,2}'\s*[A-Za-zÀ-ÿ.-]+)/gi) || [];

    return {
      title: $("title").text().trim(),
      url: finalUrl,
      tablesCount: tablesData.length,
      tables: tablesData.slice(0, 6),
      jsonLdCount: structuredJson.length,
      jsonLd: structuredJson.slice(0, 4),
      ...(nextDataPreview ? { nextDataPreview } : {}),
      snippets: goalSnippetMatches.slice(0, 30),
      textExcerpt: bodyText.slice(0, 3000)
    };
  } catch (err: any) {
    throw new Error(`Erreur lors du scraping sécurisé: ${sanitizeErrorMessage(err?.message)}`);
  }
}

export async function extractStructuredFactsFromUrls(urls: string[], maxUrls: number = 4) {
  const validUrls = Array.from(new Set(urls.filter(u => typeof u === "string" && isSafePublicHttpUrl(u)))).slice(0, maxUrls);
  if (validUrls.length === 0) return [];

  const settled = await Promise.allSettled(
    validUrls.map(url => scrapeHtmlTables(url))
  );

  return settled
    .filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof scrapeHtmlTables>>> => r.status === "fulfilled")
    .map(r => r.value)
    .filter(item => item.tablesCount > 0 || item.snippets.length > 0 || (item.jsonLdCount || 0) > 0);
}

// ══════════════════════════════════════════════════════════════════════════════
// DETERMINISTIC NORMALIZERS FOR SECONDARY APIS (ZERO LLM TRANSCRIPTION ERROR)
// ══════════════════════════════════════════════════════════════════════════════
function normalizeMatchKeySimple(s: string): string {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|cf|ac|as|sc|ss|ssc|us|ud|rc|cd|ca|bk|hc|bc)\b/gi, " ")
    .replace(/[^a-z0-9]/g, "");
}

function sameTeamLoose(a: string, b: string): boolean {
  const na = normalizeMatchKeySimple(a);
  const nb = normalizeMatchKeySimple(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function buildDeterministicMatchRecord(params: {
  date: string;
  competition: string;
  targetTeam: string;
  homeTeam: string;
  awayTeam: string;
  ftHome: number;
  ftAway: number;
  htHome?: number | null;
  htAway?: number | null;
  sourceUrl: string;
}) {
  const { date, competition, targetTeam, homeTeam, awayTeam, ftHome, ftAway, htHome, htAway, sourceUrl } = params;
  const targetIsHome = sameTeamLoose(homeTeam, targetTeam) || !sameTeamLoose(awayTeam, targetTeam);
  const oppName = targetIsHome ? awayTeam : homeTeam;
  const ftTarget = targetIsHome ? ftHome : ftAway;
  const ftOpp = targetIsHome ? ftAway : ftHome;

  const hasValidHt =
    htHome !== null && htHome !== undefined && !isNaN(Number(htHome)) &&
    htAway !== null && htAway !== undefined && !isNaN(Number(htAway));

  let htTarget = hasValidHt ? (targetIsHome ? Number(htHome) : Number(htAway)) : undefined;
  let htOpp = hasValidHt ? (targetIsHome ? Number(htAway) : Number(htHome)) : undefined;
  if (htTarget === undefined && ftTarget === 0 && ftOpp === 0) {
    htTarget = 0;
    htOpp = 0;
  }
  const hasHT = htTarget !== undefined && htOpp !== undefined;
  const h2Target = hasHT ? Math.max(0, ftTarget - htTarget!) : undefined;
  const h2Opp = hasHT ? Math.max(0, ftOpp - htOpp!) : undefined;

  return {
    date: String(date || "").slice(0, 10),
    opponent: `${oppName} (${targetIsHome ? "D" : "E"})`,
    score: `${ftTarget}-${ftOpp}`,
    goalsScored: ftTarget,
    goalsConceded: ftOpp,
    result: (ftTarget > ftOpp ? "W" : ftTarget < ftOpp ? "L" : "D") as "W" | "D" | "L",
    isHome: targetIsHome,
    timestamp: Date.parse(date || "") || Date.now(),
    MT1: hasHT ? `${htTarget}-${htOpp}` : "N/A",
    MT2: hasHT ? `${h2Target}-${h2Opp}` : "N/A",
    targetTeam,
    opponentTeam: oppName,
    homeTeam,
    awayTeam,
    targetIsHome,
    targetGoalsHT: htTarget,
    opponentGoalsHT: htOpp,
    targetGoals2H: h2Target,
    opponentGoals2H: h2Opp,
    targetGoalsFT: ftTarget,
    opponentGoalsFT: ftOpp,
    competition: competition || "Compétition Officielle",
    sourceFormat: hasHT ? `HT ${htTarget}-${htOpp}, FT ${ftTarget}-${ftOpp}` : `FT ${ftTarget}-${ftOpp} (MT N/A)`,
    sourceUrl,
    validationStatus: (hasHT ? "VALID" : "HT_MISSING") as "VALID" | "HT_MISSING",
    dataStatus: (hasHT ? "VALID" : "PARTIAL") as "VALID" | "PARTIAL"
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// 6. UNIFIED SPORTS DATA AGGREGATOR (APIs + OPEN SOURCE FALLBACK)
// ══════════════════════════════════════════════════════════════════════════════
export async function aggregateSportsData(
  homeTeam: string,
  awayTeam: string,
  sport = "football",
  onProgress?: (stage: string, label: string, detail?: string) => void
) {
  const results: {
    status: SportsApisStatus;
    verifiedEspn?: EspnVerifiedBundle | null;
    apiFootball?: any;
    footballDataOrg?: any;
    theOddsApi?: any;
    theSportsDb?: any;
    normalized?: {
      homeMatches: any[];
      awayMatches: any[];
      h2hMatches: any[];
      totalsOdds: any[];
      injuries?: { home: any[]; away: any[] };
    };
    timestamp: string;
  } = {
    status: getSportsApisStatus(),
    timestamp: new Date().toISOString()
  };

  const espnClient = new EspnPublicClient();
  const afClient = new ApiFootballClient();
  const fdClient = new FootballDataOrgClient();
  const oddsClient = new TheOddsApiClient();

  onProgress?.("init", "Résolution des flux sportifs", `Interrogation ESPN, Open-Meteo et APIs pour ${homeTeam} vs ${awayTeam}`);

  // 0. Open-Source Authoritative Anchor: ESPN Public API + Open-Meteo (10 matches + MT1/MT2 + H2H + Odds + Standings + Weather)
  const espnPromise = espnClient.collectFullMatchBundle(homeTeam, awayTeam, sport).then((bundle) => {
    if (bundle) {
      onProgress?.(
        "espn",
        "ESPN & Open-Meteo vérifiés",
        `${bundle.recentMatches.home.length}+${bundle.recentMatches.away.length} matchs officiels · ${bundle.h2hMatches.length} H2H · ${bundle.totalsOdds.length} ligne(s) O/U`
      );
    } else {
      onProgress?.("espn", "ESPN interrogé", "Complément via APIs secondaires et Google Search en cours...");
    }
    return bundle;
  }).catch(() => null);

  // 1. API-Football fetch
  if (results.status.apiFootballCom.configured && sport.toLowerCase() === "football") {
    try {
      const [homeSearchResults, awaySearchResults] = await Promise.all([
        afClient.searchTeam(homeTeam).catch(() => []),
        afClient.searchTeam(awayTeam).catch(() => [])
      ]);

      const pickBestAf = (list: any[], q: string) =>
        list.find((r) => sameTeamLoose(r?.team?.name || "", q)) || list[0];
      const homeEntry = pickBestAf(homeSearchResults, homeTeam);
      const awayEntry = pickBestAf(awaySearchResults, awayTeam);
      const homeId = homeEntry?.team?.id;
      const awayId = awayEntry?.team?.id;

      if (homeId || awayId) {
        const [homeMatches, awayMatches, h2h, homeInjuries, awayInjuries] = await Promise.all([
          homeId ? afClient.getLastTeamFixtures(homeId, 10).catch(() => []) : [],
          awayId ? afClient.getLastTeamFixtures(awayId, 10).catch(() => []) : [],
          homeId && awayId ? afClient.getHeadToHead(homeId, awayId, 10).catch(() => []) : [],
          homeId ? afClient.getInjuries(homeId).catch(() => []) : [],
          awayId ? afClient.getInjuries(awayId).catch(() => []) : []
        ]);

        const compactFixture = (f: any) => ({
          id: f?.fixture?.id,
          date: f?.fixture?.date?.slice(0, 10),
          league: f?.league?.name,
          home: f?.teams?.home?.name,
          away: f?.teams?.away?.name,
          halftime: f?.score?.halftime,
          fulltime: f?.score?.fulltime
        });

        if (homeMatches.length > 0 || awayMatches.length > 0) {
          results.apiFootball = {
            homeTeam: homeEntry?.team?.name,
            awayTeam: awayEntry?.team?.name,
            homeLast10Matches: homeMatches.map(compactFixture),
            awayLast10Matches: awayMatches.map(compactFixture),
            headToHead: h2h.slice(0, 6).map(compactFixture),
            injuries: {
              home: homeInjuries.slice(0, 8).map((inj: any) => ({ player: inj?.player?.name, reason: inj?.player?.reason })),
              away: awayInjuries.slice(0, 8).map((inj: any) => ({ player: inj?.player?.name, reason: inj?.player?.reason }))
            }
          };
        }
      }
    } catch (err: any) {
      console.warn("[API-Football Aggregator Notice]", err?.message);
    }
  }

  // 2. Football-Data.org fetch
  if (results.status.footballDataOrg.configured && sport.toLowerCase() === "football") {
    try {
      const [homeSearch, awaySearch] = await Promise.all([
        fdClient.searchTeam(homeTeam).catch(() => null),
        fdClient.searchTeam(awayTeam).catch(() => null)
      ]);

      const homeFd = (homeSearch?.teams || []).find((t: any) => sameTeamLoose(t?.name || "", homeTeam)) || homeSearch?.teams?.[0];
      const awayFd = (awaySearch?.teams || []).find((t: any) => sameTeamLoose(t?.name || "", awayTeam)) || awaySearch?.teams?.[0];
      const homeId = homeFd?.id;
      const awayId = awayFd?.id;

      if (homeId || awayId) {
        const [homeMatchesRes, awayMatchesRes] = await Promise.all([
          homeId ? fdClient.getTeamMatches(homeId, 10).catch(() => null) : null,
          awayId ? fdClient.getTeamMatches(awayId, 10).catch(() => null) : null
        ]);
        const homeMatches = homeMatchesRes?.matches || [];
        const awayMatches = awayMatchesRes?.matches || [];

        if (homeMatches.length > 0 || awayMatches.length > 0) {
          results.footballDataOrg = {
            homeTeam: homeFd?.name,
            awayTeam: awayFd?.name,
            homeMatches: homeMatches.map((m: any) => ({
              id: m?.id,
              date: m?.utcDate?.slice(0, 10),
              competition: m?.competition?.name,
              home: m?.homeTeam?.name,
              away: m?.awayTeam?.name,
              halftime: m?.score?.halfTime,
              fulltime: m?.score?.fullTime
            })),
            awayMatches: awayMatches.map((m: any) => ({
              id: m?.id,
              date: m?.utcDate?.slice(0, 10),
              competition: m?.competition?.name,
              home: m?.homeTeam?.name,
              away: m?.awayTeam?.name,
              halftime: m?.score?.halfTime,
              fulltime: m?.score?.fullTime
            }))
          };
        }
      }
    } catch (err: any) {
      console.warn("[Football-Data.org Aggregator Notice]", err?.message);
    }
  }

  // 3. The Odds API fetch (with proper sport routing)
  if (results.status.theOddsApi.configured) {
    try {
      const oddsMatch = await oddsClient.findOddsForMatch(homeTeam, awayTeam, undefined, sport);
      if (oddsMatch) {
        results.theOddsApi = oddsMatch;
        onProgress?.("odds", "Cotes The Odds API", "Cotes appariées Over/Under récupérées.");
      }
    } catch (err: any) {
      console.warn("[The Odds API Aggregator Notice]", err?.message);
    }
  }

  // Resolve ESPN verified bundle
  results.verifiedEspn = await espnPromise;

  // 4. Open-source secondary anchor (TheSportsDB public v1/123) whenever ESPN & private APIs return < 5 matches
  const espnHomeCount = results.verifiedEspn?.recentMatches?.home?.length || 0;
  const espnAwayCount = results.verifiedEspn?.recentMatches?.away?.length || 0;
  const afCount = (results.apiFootball?.homeLast10Matches?.length || 0) + (results.apiFootball?.awayLast10Matches?.length || 0);
  const fdCount = (results.footballDataOrg?.homeMatches?.length || 0) + (results.footballDataOrg?.awayMatches?.length || 0);
  if (espnHomeCount < 5 || espnAwayCount < 5 || (afCount < 10 && fdCount < 10 && espnHomeCount === 0)) {
    try {
      const tsdb = new TheSportsDbPublicClient();
      const [homeData, awayData] = await Promise.all([
        tsdb.searchTeamAndRecentEvents(homeTeam, sport),
        tsdb.searchTeamAndRecentEvents(awayTeam, sport)
      ]);
      if (homeData || awayData) {
        results.theSportsDb = { home: homeData, away: awayData };
      }
    } catch {
      // Optional public anchor - silent fail
    }
  }

  // 5. Deterministically build normalized fallback matches & paired Totals odds across all APIs
  const normHomeMatches: any[] = [...(results.verifiedEspn?.recentMatches?.home || [])];
  const normAwayMatches: any[] = [...(results.verifiedEspn?.recentMatches?.away || [])];

  const appendUniqueNormalized = (targetList: any[], candidate: any) => {
    const cOpp = normalizeMatchKeySimple(candidate.opponentTeam || candidate.opponent || "");
    const exists = targetList.some(
      (x) => x.date === candidate.date && normalizeMatchKeySimple(x.opponentTeam || x.opponent || "") === cOpp
    );
    if (!exists) targetList.push(candidate);
  };

  if (results.apiFootball) {
    for (const f of results.apiFootball.homeLast10Matches || []) {
      if (typeof f?.fulltime?.home === "number" && typeof f?.fulltime?.away === "number") {
        appendUniqueNormalized(normHomeMatches, buildDeterministicMatchRecord({
          date: f.date,
          competition: f.league,
          targetTeam: results.apiFootball.homeTeam || homeTeam,
          homeTeam: f.home,
          awayTeam: f.away,
          ftHome: f.fulltime.home,
          ftAway: f.fulltime.away,
          htHome: f.halftime?.home,
          htAway: f.halftime?.away,
          sourceUrl: f.id ? `https://www.api-football.com/fixture/${f.id}` : "https://www.api-football.com"
        }));
      }
    }
    for (const f of results.apiFootball.awayLast10Matches || []) {
      if (typeof f?.fulltime?.home === "number" && typeof f?.fulltime?.away === "number") {
        appendUniqueNormalized(normAwayMatches, buildDeterministicMatchRecord({
          date: f.date,
          competition: f.league,
          targetTeam: results.apiFootball.awayTeam || awayTeam,
          homeTeam: f.home,
          awayTeam: f.away,
          ftHome: f.fulltime.home,
          ftAway: f.fulltime.away,
          htHome: f.halftime?.home,
          htAway: f.halftime?.away,
          sourceUrl: f.id ? `https://www.api-football.com/fixture/${f.id}` : "https://www.api-football.com"
        }));
      }
    }
  }

  if (results.footballDataOrg) {
    for (const m of results.footballDataOrg.homeMatches || []) {
      if (typeof m?.fulltime?.home === "number" && typeof m?.fulltime?.away === "number") {
        appendUniqueNormalized(normHomeMatches, buildDeterministicMatchRecord({
          date: m.date,
          competition: m.competition,
          targetTeam: results.footballDataOrg.homeTeam || homeTeam,
          homeTeam: m.home,
          awayTeam: m.away,
          ftHome: m.fulltime.home,
          ftAway: m.fulltime.away,
          htHome: m.halftime?.home,
          htAway: m.halftime?.away,
          sourceUrl: "https://www.football-data.org"
        }));
      }
    }
    for (const m of results.footballDataOrg.awayMatches || []) {
      if (typeof m?.fulltime?.home === "number" && typeof m?.fulltime?.away === "number") {
        appendUniqueNormalized(normAwayMatches, buildDeterministicMatchRecord({
          date: m.date,
          competition: m.competition,
          targetTeam: results.footballDataOrg.awayTeam || awayTeam,
          homeTeam: m.home,
          awayTeam: m.away,
          ftHome: m.fulltime.home,
          ftAway: m.fulltime.away,
          htHome: m.halftime?.home,
          htAway: m.halftime?.away,
          sourceUrl: "https://www.football-data.org"
        }));
      }
    }
  }

  if (results.theSportsDb?.home?.recentEvents) {
    for (const ev of results.theSportsDb.home.recentEvents) {
      if (typeof ev.homeScore === "number" && typeof ev.awayScore === "number") {
        appendUniqueNormalized(normHomeMatches, buildDeterministicMatchRecord({
          date: ev.date,
          competition: ev.league,
          targetTeam: results.theSportsDb.home.name || homeTeam,
          homeTeam: ev.homeTeam,
          awayTeam: ev.awayTeam,
          ftHome: ev.homeScore,
          ftAway: ev.awayScore,
          sourceUrl: ev.sourceUrl || "https://www.thesportsdb.com"
        }));
      }
    }
  }

  if (results.theSportsDb?.away?.recentEvents) {
    for (const ev of results.theSportsDb.away.recentEvents) {
      if (typeof ev.homeScore === "number" && typeof ev.awayScore === "number") {
        appendUniqueNormalized(normAwayMatches, buildDeterministicMatchRecord({
          date: ev.date,
          competition: ev.league,
          targetTeam: results.theSportsDb.away.name || awayTeam,
          homeTeam: ev.homeTeam,
          awayTeam: ev.awayTeam,
          ftHome: ev.homeScore,
          ftAway: ev.awayScore,
          sourceUrl: ev.sourceUrl || "https://www.thesportsdb.com"
        }));
      }
    }
  }

  const normalizedOdds: any[] = [...(results.verifiedEspn?.totalsOdds || [])];
  if (results.theOddsApi?.match?.bookmakers) {
    for (const bm of results.theOddsApi.match.bookmakers) {
      const totalsMarket = (bm.markets || []).find((mk: any) => mk.key === "totals");
      const outcomes: any[] = totalsMarket?.outcomes || [];
      const over = outcomes.find((o: any) => String(o.name).toLowerCase() === "over");
      const under = outcomes.find((o: any) => String(o.name).toLowerCase() === "under" && (over ? o.point === over.point : true));
      if (over && under && typeof over.price === "number" && typeof under.price === "number" && typeof over.point === "number") {
        normalizedOdds.push({
          period: "TR",
          scope: "common",
          line: over.point,
          overOdd: over.price,
          underOdd: under.price,
          bookmaker: bm.title || bm.key,
          isAsian: over.point % 1 === 0,
          sourceUrl: "https://the-odds-api.com"
        });
      }
    }
  }

  results.normalized = {
    homeMatches: normHomeMatches.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 10),
    awayMatches: normAwayMatches.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 10),
    h2hMatches: results.verifiedEspn?.h2hMatches || [],
    totalsOdds: normalizedOdds,
    ...(results.apiFootball?.injuries ? { injuries: results.apiFootball.injuries } : {})
  };

  onProgress?.(
    "normalized",
    "Normalisation terminée",
    `${results.normalized.homeMatches.length}+${results.normalized.awayMatches.length} matchs normalisés · ${normalizedOdds.length} ligne(s) O/U`
  );

  return results;
}

export async function getUpcomingFixtures(
  sport = "football",
  dateFrom?: string,
  dateTo?: string
): Promise<UpcomingFixtureData[]> {
  const status = getSportsApisStatus();
  const today = new Date();
  const startIso = dateFrom || today.toISOString().slice(0, 10);
  const endDateObj = new Date(today);
  endDateObj.setDate(endDateObj.getDate() + 3);
  const endIso = dateTo || endDateObj.toISOString().slice(0, 10);

  const collected: UpcomingFixtureData[] = [];

  if (status.theOddsApi.configured) {
    try {
      const oddsClient = new TheOddsApiClient();
      const oddsFixtures = await oddsClient.getUpcomingTotalsFixtures(sport, startIso, endIso);
      collected.push(...oddsFixtures);
    } catch {
      // Optional private API
    }
  }

  if (sport === "football" && status.footballDataOrg.configured) {
    try {
      const fdClient = new FootballDataOrgClient();
      const fdMatches = await fdClient.getUpcomingMatches(startIso, endIso);
      for (const m of fdMatches) {
        if (!m?.homeTeam?.name || !m?.awayTeam?.name) continue;
        collected.push({
          id: `fd-${m.id || `${m.homeTeam.name}-${m.awayTeam.name}`}`,
          sport: "football",
          homeTeam: m.homeTeam.name,
          awayTeam: m.awayTeam.name,
          competition: m.competition?.name || "Compétition Officielle",
          date: m.utcDate ? String(m.utcDate).slice(0, 10) : startIso,
          time: m.utcDate ? String(m.utcDate).slice(11, 16) : undefined,
          sourceUrl: "https://www.football-data.org"
        });
      }
    } catch {
      // Optional private API
    }
  }

  // Always check ESPN scoreboards + TheSportsDB public endpoints (open source, zero key required)
  const [espnFixtures, tsdbResults] = await Promise.all([
    getEspnUpcomingScoreboardFixtures(sport, startIso, endIso).catch(() => []),
    (async () => {
      const tsdb = new TheSportsDbPublicClient();
      const datesToCheck: string[] = [startIso];
      if (endIso !== startIso) {
        const nextDay = new Date(startIso);
        nextDay.setDate(nextDay.getDate() + 1);
        const nextIso = nextDay.toISOString().slice(0, 10);
        if (nextIso <= endIso) datesToCheck.push(nextIso);
      }
      return (await Promise.all(datesToCheck.map((d) => tsdb.getEventsByDay(d, sport)))).flat();
    })()
  ]);

  collected.push(...espnFixtures, ...tsdbResults);

  // Strict date window + normalized key deduplication keeping fixtures with Totals odds prioritized
  const deduped = new Map<string, UpcomingFixtureData>();
  for (const item of collected) {
    if (item.date && (item.date < startIso || item.date > endIso)) continue;
    const key = `${normalizeMatchKeySimple(item.homeTeam)}__${normalizeMatchKeySimple(item.awayTeam)}__${item.date}`;
    const existing = deduped.get(key);
    if (!existing || (!existing.overOdd && item.overOdd)) {
      deduped.set(key, item);
    }
  }

  return Array.from(deduped.values()).slice(0, 20);
}

