import { NextResponse } from "next/server";

export interface RSSItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  category?: string;
  imageUrl?: string;
  source?: string;
  section?: string;
}

export interface RSSFeed {
  title: string;
  description: string;
  link: string;
  items: RSSItem[];
  categories: {
    brasil: RSSItem[];
    mundo: RSSItem[];
    economia: RSSItem[];
    tecnologia: RSSItem[];
    esportes: RSSItem[];
    entretenimento: RSSItem[];
  };
  lastBuildDate?: string;
}

// Lista de feeds RSS organizados por categoria
const RSS_FEEDS = {
  geral: [
    { url: "https://rss.uol.com.br/feed/noticias.xml", source: "UOL" },
    { url: "https://g1.globo.com/rss/g1/", source: "G1" },
    { url: "https://feeds.folha.uol.com.br/emcimadahora/rss091.xml", source: "Folha" },
  ],
  brasil: [
    { url: "https://g1.globo.com/rss/g1/brasil/", source: "G1" },
    { url: "https://feeds.folha.uol.com.br/poder/rss091.xml", source: "Folha" },
    { url: "https://rss.uol.com.br/feed/noticias.xml", source: "UOL" },
  ],
  mundo: [
    { url: "https://g1.globo.com/rss/g1/mundo/", source: "G1" },
    { url: "https://feeds.folha.uol.com.br/mundo/rss091.xml", source: "Folha" },
    { url: "https://rss.uol.com.br/feed/noticias.xml", source: "UOL" },
  ],
  economia: [
    { url: "https://g1.globo.com/rss/g1/economia/", source: "G1" },
    { url: "https://feeds.folha.uol.com.br/mercado/rss091.xml", source: "Folha" },
    { url: "https://rss.uol.com.br/feed/economia.xml", source: "UOL" },
  ],
  tecnologia: [
    { url: "https://g1.globo.com/rss/g1/tecnologia/", source: "G1" },
    { url: "https://feeds.folha.uol.com.br/tec/rss091.xml", source: "Folha" },
    { url: "https://rss.uol.com.br/feed/tecnologia.xml", source: "UOL" },
  ],
  esportes: [
    { url: "https://ge.globo.com/rss.xml", source: "GE" },
    { url: "https://feeds.folha.uol.com.br/esporte/rss091.xml", source: "Folha" },
    { url: "https://rss.uol.com.br/feed/esporte.xml", source: "UOL" },
  ],
  entretenimento: [
    { url: "https://g1.globo.com/rss/g1/pop-arte/", source: "G1" },
    { url: "https://feeds.folha.uol.com.br/ilustrada/rss091.xml", source: "Folha" },
    { url: "https://rss.uol.com.br/feed/entretenimento.xml", source: "UOL" },
  ],
};

function extractImageFromContent(content: string): string | null {
  const mediaMatch = content.match(/url=["']([^"']+)["']/);
  if (mediaMatch) return mediaMatch[1];

  const imgMatch = content.match(/<img[^>]+src=["']([^"']+)["']/);
  if (imgMatch) return imgMatch[1];

  const enclosureMatch = content.match(/enclosure[^>]+url=["']([^"']+)["']/);
  if (enclosureMatch) return enclosureMatch[1];

  return null;
}

function parseRSSXML(xml: string, source: string, section?: string): RSSItem[] {
  const items: RSSItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const itemContent = match[1];

    const titleMatch = itemContent.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const linkMatch = itemContent.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
    const descMatch = itemContent.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
    const pubDateMatch = itemContent.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const categoryMatch = itemContent.match(/<category>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/category>/i);

    const mediaContentMatch = itemContent.match(/<media:content[^>]+url=["']([^"']+)["']/i);
    const enclosureMatch = itemContent.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
    const mediaThumbMatch = itemContent.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i);

    const imageUrl =
      mediaContentMatch?.[1] ||
      mediaThumbMatch?.[1] ||
      enclosureMatch?.[1] ||
      extractImageFromContent(itemContent);

    if (titleMatch && linkMatch) {
      const title = titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim();
      const link = linkMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim();
      const description = descMatch
        ? descMatch[1]
            .replace(/<!\[CDATA\[|\]\]>/g, "")
            .replace(/<[^>]*>/g, "")
            .trim()
            .substring(0, 200)
        : "";

      items.push({
        title,
        link,
        description,
        pubDate: pubDateMatch?.[1] || new Date().toISOString(),
        category: categoryMatch?.[1]?.replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
        imageUrl: imageUrl || undefined,
        source,
        section,
      });
    }
  }

  return items;
}

async function fetchRSSFeed(url: string, source: string, section?: string): Promise<RSSItem[]> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; RSSReader/1.0)",
      },
      next: { revalidate: 300 },
    });

    if (!response.ok) {
      console.error(`Failed to fetch ${url}: ${response.status}`);
      return [];
    }

    const xml = await response.text();
    return parseRSSXML(xml, source, section);
  } catch (error) {
    console.error(`Error fetching ${url}:`, error);
    return [];
  }
}

async function fetchCategoryFeeds(category: keyof typeof RSS_FEEDS): Promise<RSSItem[]> {
  const feeds = RSS_FEEDS[category];
  const feedPromises = feeds.map((feed) => fetchRSSFeed(feed.url, feed.source, category));
  const allItems = await Promise.all(feedPromises);

  // Remove duplicatas baseado no título e ordena por data
  const seen = new Set<string>();
  return allItems
    .flat()
    .filter((item) => {
      const key = item.title.toLowerCase().substring(0, 50);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => new Date(b.pubDate).getTime() - new Date(a.pubDate).getTime())
    .slice(0, 15);
}

export async function GET() {
  try {
    // Busca todas as categorias em paralelo
    const [geral, brasil, mundo, economia, tecnologia, esportes, entretenimento] = await Promise.all([
      fetchCategoryFeeds("geral"),
      fetchCategoryFeeds("brasil"),
      fetchCategoryFeeds("mundo"),
      fetchCategoryFeeds("economia"),
      fetchCategoryFeeds("tecnologia"),
      fetchCategoryFeeds("esportes"),
      fetchCategoryFeeds("entretenimento"),
    ]);

    const feed: RSSFeed = {
      title: "Portal de Notícias",
      description: "Agregador de notícias em tempo real",
      link: "/",
      items: geral,
      categories: {
        brasil,
        mundo,
        economia,
        tecnologia,
        esportes,
        entretenimento,
      },
      lastBuildDate: new Date().toISOString(),
    };

    return NextResponse.json(feed, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (error) {
    console.error("Error fetching RSS feeds:", error);
    return NextResponse.json({ error: "Failed to fetch RSS feeds" }, { status: 500 });
  }
}
