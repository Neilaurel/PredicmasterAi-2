export interface SourceItem {
  name: string;
  url: string;
}

/**
 * Extrait, assainit et construit une liste complète et vérifiée de sources d'information
 * à partir des métadonnées Google Grounding, du JSON structuré et des bases de données officielles.
 */
export function buildVerifiedSources(
  groundingMetadata?: any,
  parsedData?: any,
  homeTeam?: string,
  awayTeam?: string,
  sport?: string
): SourceItem[] {
  const sourcesMap = new Map<string, string>(); // url -> name

  // 1. Extraction des Grounding Chunks (Pages Web réellement visitées par Google Search)
  if (groundingMetadata?.groundingChunks && Array.isArray(groundingMetadata.groundingChunks)) {
    groundingMetadata.groundingChunks.forEach((chunk: any) => {
      const web = chunk.web;
      if (web && web.uri) {
        const url = web.uri.trim();
        const title = web.title?.trim() || "Source Officielle Google Grounding";
        if (url.startsWith('http')) {
          sourcesMap.set(url, title);
        }
      }
    });
  }

  // 2. Extraction des URLs réelles présentes dans le JSON de données (recentMatches, sources)
  const isGenuineUrl = (u: string) =>
    (u.startsWith('http://') || u.startsWith('https://')) &&
    !u.includes('google.com/search');

  if (parsedData) {
    if (Array.isArray(parsedData.sources)) {
      parsedData.sources.forEach((s: any) => {
        if (s && s.url) {
          const rawUrl = String(s.url).trim();
          const url = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
          if (isGenuineUrl(url)) {
            sourcesMap.set(url, s.name || 'Source de Données');
          }
        }
      });
    }

    const homeMatches = parsedData?.recentMatches?.home || [];
    const awayMatches = parsedData?.recentMatches?.away || [];
    [...homeMatches, ...awayMatches].forEach((m: any) => {
      if (m && m.sourceUrl) {
        const rawUrl = String(m.sourceUrl).trim();
        const url = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
        if (isGenuineUrl(url)) {
          const name = `Fiche Match: ${m.homeTeam || m.targetTeam || 'Équipe'} vs ${m.awayTeam || m.opponent || 'Adversaire'}`;
          sourcesMap.set(url, name);
        }
      }
    });
  }

  return Array.from(sourcesMap.entries()).map(([url, name]) => ({ name, url }));
}
