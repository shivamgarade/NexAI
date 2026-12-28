import * as cheerio from 'cheerio';
import { extractLinkContent, isValidUrl } from './linkExtractor.service.js';
import * as memoryService from './memory.service.js';
import { Project } from '../models/Project.js';
import { Document } from '../models/Document.js';
import { LibraryItem } from '../models/LibraryItem.js';
import { imageGenService } from './imageGen.service.js';
import { getGeminiClient, getModelName } from '../config/gemini.js';
import { logger } from '../utils/logger.js';

/**
 * Evaluates whether a search result is genuinely relevant to the query keywords.
 * Filters out bot-deflection filler pages (e.g. login pages, unrelated localized portals, tracking hubs).
 *
 * @param {string} query
 * @param {string} title
 * @param {string} snippet
 * @returns {boolean}
 */
export function isResultRelevant(query, title = '', snippet = '', url = '') {
  if (!title && !snippet) return false;

  const textToSearch = `${title} ${snippet} ${url}`.toLowerCase();

  // Known spam domains, VPN affiliates, Chinese video portals, and bot-deflection filler
  const botDeflectionPatterns = [
    'surfshark',
    'nordvpn',
    'expressvpn',
    'cyberghost',
    'purevpn',
    'ipvanish',
    'privateinternetaccess',
    'khan academy',
    'log into facebook',
    'facebook login',
    'shipmentlink',
    'cargo tracking',
    'unsupported device models youtube',
    'primetime channel subscription',
    'jimeng',
    'jianying',
    '11ai.cn',
    'ai-321',
    'seedance',
    'douyin',
  ];

  if (botDeflectionPatterns.some((pattern) => textToSearch.includes(pattern))) {
    return false;
  }

  // If query is in Latin/English characters, reject Chinese/CJK localized spam results
  const hasCjk = /[\u4e00-\u9fa5\u3040-\u30ff]/.test(title + snippet);
  const queryHasCjk = /[\u4e00-\u9fa5\u3040-\u30ff]/.test(query);
  if (hasCjk && !queryHasCjk) {
    return false;
  }

  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'of', 'for', 'with', 'by',
    'to', 'is', 'it', 'was', 'are', 'be', 'what', 'who', 'how', 'when', 'where',
    'did', 'does', 'from', 'about', 'some', 'give', 'tell', 'show',
  ]);

  const queryKeywords = query
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w));

  if (queryKeywords.length === 0) {
    return true;
  }

  // At least one significant query keyword must be present in the title, snippet, or url
  const matchingKeywords = queryKeywords.filter((word) => textToSearch.includes(word));
  return matchingKeywords.length > 0;
}

/**
 * Resolves live real-time weather using Open-Meteo API (100% free, zero keys required).
 * Handles city/region lookups with geocoding.
 *
 * @param {string} query
 * @returns {Promise<object|null>}
 */
export async function fetchLiveWeather(query) {
  try {
    const isWeatherQuery = /\b(weather|temperature|temp|forecast|climate|rain|humidity|wind)\b/i.test(query);
    if (!isWeatherQuery) return null;

    const cleanLocation = query
      .replace(/\b(weather|temperature|temp|forecast|climate|current|today|live|conditions|in|at|of|for)\b/gi, ' ')
      .trim();
    if (!cleanLocation) return null;

    const words = cleanLocation.split(/\s+/).filter((w) => w.length > 2);
    const candidates = [cleanLocation, words.slice(0, 2).join(' '), ...words];

    for (const candidate of candidates) {
      if (!candidate) continue;
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(candidate)}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl);
      if (!geoRes.ok) continue;
      const geoData = await geoRes.json();
      const loc = geoData.results?.[0];
      if (!loc) continue;

      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current_weather=true`;
      const wRes = await fetch(weatherUrl);
      if (!wRes.ok) continue;
      const wData = await wRes.json();
      const curr = wData.current_weather;
      if (!curr) continue;

      const wmoMap = {
        0: 'Clear sky',
        1: 'Mainly clear',
        2: 'Partly cloudy',
        3: 'Overcast',
        45: 'Foggy',
        48: 'Depositing rime fog',
        51: 'Light drizzle',
        53: 'Moderate drizzle',
        55: 'Dense drizzle',
        61: 'Slight rain',
        63: 'Moderate rain',
        65: 'Heavy rain',
        71: 'Slight snowfall',
        73: 'Moderate snowfall',
        75: 'Heavy snowfall',
        80: 'Slight rain showers',
        81: 'Moderate rain showers',
        82: 'Violent rain showers',
        95: 'Thunderstorm',
      };
      const condition = wmoMap[curr.weathercode] || 'Clear';
      const placeName = [loc.name, loc.admin1, loc.country].filter(Boolean).join(', ');

      return {
        title: `Live Weather Report for ${placeName}`,
        snippet: `Current temperature in ${placeName} is ${curr.temperature}°C (${Math.round((curr.temperature * 9) / 5 + 32)}°F). Sky condition: ${condition}. Wind speed: ${curr.windspeed} km/h (direction ${curr.winddirection}°). Verified via Open-Meteo Meteorological Service.`,
        url: `https://open-meteo.com/en/docs?latitude=${loc.latitude}&longitude=${loc.longitude}`,
        domain: 'open-meteo.com',
      };
    }
  } catch (err) {
    logger.warn({ error: err.message }, 'Live weather lookup warning');
  }
  return null;
}

/**
 * Normalizes and strips conversational filler phrases and common typos from search queries.
 *
 * @param {string} rawQuery
 * @returns {string}
 */
export function sanitizeSearchQuery(rawQuery = '') {
  if (!rawQuery || typeof rawQuery !== 'string') return '';
  let query = rawQuery.trim();
  // Strip conversational chat preambles like "i mean", "i meant", "can you tell me about", etc.
  query = query.replace(/^(i\s+(?:mean|meand|meant|wanted|am\s+asking\s+about)|tell\s+me\s+about|what\s+is|what\s+are|do\s+you\s+know\s+about|can\s+you\s+search\s+for|search\s+for)\s+/i, '');
  // Normalize common user typos in search terms (e.g. "gemnin modoels" -> "gemini models")
  query = query.replace(/\bgemnin\b/gi, 'gemini').replace(/\bmodoels?\b/gi, 'models');
  return query.trim();
}

/**
 * Searches DuckDuckGo Lite (100% free, high rate limit, rich organic search snippets with zero bot challenges).
 *
 * @param {string} cleanQuery
 * @param {number} [maxResults=6]
 * @returns {Promise<Array<{ title: string, snippet: string, url: string, domain: string }>>}
 */
export async function searchDuckDuckGoLite(cleanQuery, maxResults = 6) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const res = await fetch('https://lite.duckduckgo.com/lite/', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: 'https://lite.duckduckgo.com',
        Referer: 'https://lite.duckduckgo.com/',
      },
      body: `q=${encodeURIComponent(cleanQuery)}&kl=us-en`,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const html = await res.text();
      const $ = cheerio.load(html);
      const items = [];
      $('a.result-link').each((_, el) => {
        if (items.length >= maxResults) return;
        const title = $(el).text().trim();
        let rawUrl = $(el).attr('href') || '';
        if (rawUrl.includes('uddg=')) {
          try {
            const match = rawUrl.match(/uddg=([^&]+)/);
            if (match) rawUrl = decodeURIComponent(match[1]);
          } catch {}
        }
        const snippetTr = $(el).closest('tr').next('tr');
        const snippet = snippetTr.find('.result-snippet').text().trim();
        if (title && snippet && isResultRelevant(cleanQuery, title, snippet, rawUrl)) {
          let domain = 'duckduckgo.com';
          try {
            domain = new URL(rawUrl).hostname.replace(/^www\./, '');
          } catch {}
          items.push({
            title,
            snippet,
            url: rawUrl,
            domain,
          });
        }
      });
      return items;
    }
  } catch (err) {
    logger.warn({ error: err.message, query: cleanQuery }, 'DuckDuckGo Lite search tier skipped');
  }
  return [];
}

/**
 * Searches the web using a 100% free multi-tiered search waterfall:
 * - Tier 1: DuckDuckGo Lite (Free, high-limit, rich multi-sentence organic snippets, zero bot challenges)
 * - Tier 2: Gemini Google Search Grounding (Live Google Search via official @google/genai free tier)
 * - Tier 3: Google News RSS (Live real-time breaking articles)
 * - Tier 4: Wikipedia Full Text Search API (Free, high-quality encyclopedia & factual reference)
 * - Tier 5: DuckDuckGo Instant Answer API
 *
 * @param {string} query
 * @returns {Promise<{ query: string, source?: string, resultsCount: number, results: Array<{ title: string, snippet: string, url: string }> }>}
 */
export async function performWebSearch(query) {
  const sanitized = sanitizeSearchQuery(query);
  const cleanQuery = sanitized || (typeof query === 'string' ? query.trim() : '');
  if (!cleanQuery) {
    return { query, resultsCount: 0, results: [] };
  }

  const collectedResults = [];
  const seenUrls = new Set();

  function addResult(item) {
    if (!item?.url || !item?.title) return;
    const normUrl = item.url.replace(/\/+$/, '').toLowerCase();
    if (!seenUrls.has(normUrl)) {
      seenUrls.add(normUrl);
      collectedResults.push(item);
    }
  }

  // Tier 0: Instant Real-Time Meteorological Weather Lookup for weather queries
  try {
    const weatherResult = await fetchLiveWeather(cleanQuery);
    if (weatherResult) {
      addResult(weatherResult);
      // If the query was primarily asking for weather, return immediately with verified live data
      if (/\b(weather|temperature|temp|climate|forecast)\b/i.test(cleanQuery)) {
        return {
          query: cleanQuery,
          source: 'Open-Meteo Meteorological Service',
          resultsCount: 1,
          results: [weatherResult],
        };
      }
    }
  } catch (weatherErr) {
    logger.warn({ error: weatherErr.message }, 'Live weather tier warning');
  }

  // Tier 1: DuckDuckGo Lite (100% free, fast, high rate limit, rich organic search snippets)
  try {
    const ddgResults = await searchDuckDuckGoLite(cleanQuery, 6);
    for (const r of ddgResults) {
      addResult(r);
    }
    if (collectedResults.length >= 2) {
      return {
        query: cleanQuery,
        source: collectedResults[0]?.domain || 'Live Web',
        resultsCount: collectedResults.length,
        results: collectedResults.slice(0, 6),
      };
    }
  } catch (ddgErr) {
    logger.warn({ error: ddgErr.message, query: cleanQuery }, 'DuckDuckGo Lite tier skipped');
  }

  // 1. Tier 1: Gemini Google Search Grounding (Live Google Search via @google/genai)
  try {
    const client = getGeminiClient();
    if (client) {
      const modelName = getModelName('flash');
      const response = await client.models.generateContent({
        model: modelName,
        contents: `What are the most accurate, real-time facts and authoritative web sources for: "${cleanQuery}"? Summarize factually and list primary web URLs.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const candidate = response.candidates?.[0];
      const grounding = candidate?.groundingMetadata;
      const chunks = grounding?.groundingChunks || [];

      for (const chunk of chunks) {
        if (chunk.web?.uri) {
          const title = chunk.web.title || cleanQuery;
          const snippet = (chunk.web.title ? `${chunk.web.title}: ` : '') + (response.text?.slice(0, 260) || '');
          if (isResultRelevant(cleanQuery, title, snippet, chunk.web.uri)) {
            addResult({
              title,
              snippet,
              url: chunk.web.uri,
            });
          }
        }
      }

      if (collectedResults.length >= 3) {
        return {
          query: cleanQuery,
          source: 'Google Search (Grounding)',
          resultsCount: collectedResults.length,
          results: collectedResults.slice(0, 6),
        };
      }
    }
  } catch (groundingErr) {
    logger.warn({ error: groundingErr.message, query: cleanQuery }, 'Gemini Google Grounding search tier bypassed, cascading to free web APIs');
  }

  // Tier 1.5: Google Real-Time Live Feed Search (100% Free, live real-time articles & news, zero 429 quota exhaustion)
  try {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQuery)}&hl=en-US&gl=US&ceid=US:en`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const rssRes = await fetch(rssUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });
    clearTimeout(timeoutId);

    if (rssRes.ok) {
      const xml = await rssRes.text();
      const $ = cheerio.load(xml, { xmlMode: true });
      $('item').each((_, el) => {
        if (collectedResults.length >= 6) return;
        const title = $(el).find('title').text().trim();
        const link = $(el).find('link').text().trim();
        const pubDate = $(el).find('pubDate').text().trim();
        const sourceName = $(el).find('source').text().trim();
        const sourceUrl = $(el).find('source').attr('url') || '';
        const descRaw = $(el).find('description').text();
        const descText = descRaw.replace(/<[^>]+>/g, '').trim();

        const finalUrl = sourceUrl && isValidUrl(sourceUrl) ? sourceUrl : link;

        if (title && finalUrl && isResultRelevant(cleanQuery, title, descText, finalUrl)) {
          const cleanHeadline = title.replace(/\s+-\s+.*$/, '').replace(/&nbsp;/g, ' ').trim();
          const cleanSnippet = pubDate
            ? `Reported ${pubDate} by ${sourceName || 'News Media'}: "${cleanHeadline}". Real-time live report.`
            : `Published by ${sourceName || 'News Media'}: "${cleanHeadline}".`;

          addResult({
            title: sourceName ? `${cleanHeadline} (${sourceName})` : cleanHeadline,
            snippet: cleanSnippet,
            url: finalUrl,
            publishedAt: pubDate,
            domain: sourceName || (sourceUrl ? new URL(sourceUrl).hostname : 'news.google.com'),
          });
        }
      });
    }
  } catch (rssErr) {
    logger.warn({ error: rssErr.message, query: cleanQuery }, 'Google Live Search tier bypassed, attempting other search tiers');
  }

  // 2. Tier 2: Wikipedia Full Text Search API (Zero quota, high-quality reference data)
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQuery)}&format=json&utf8=1&srlimit=6`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const response = await fetch(wikiUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      const searchItems = data?.query?.search || [];

      for (const item of searchItems) {
        const cleanSnippet = (item.snippet || '')
          .replace(/<span class="searchmatch">/g, '')
          .replace(/<\/span>/g, '')
          .replace(/&quot;/g, '"')
          .replace(/&#039;/g, "'")
          .replace(/&amp;/g, '&');

        const wikiUrlLink = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
        if (isResultRelevant(cleanQuery, item.title, cleanSnippet, wikiUrlLink)) {
          addResult({
            title: item.title,
            snippet: cleanSnippet || item.title,
            url: wikiUrlLink,
            domain: 'en.wikipedia.org',
          });
        }
      }
    }
  } catch (wikiErr) {
    logger.warn({ error: wikiErr.message, query: cleanQuery }, 'Wikipedia search fallback failed');
  }

  // 3. Tier 3: DuckDuckGo Instant Answer API
  try {
    const iaUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);
    const iaRes = await fetch(iaUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (iaRes.ok) {
      const data = await iaRes.json();
      if (data.AbstractText && data.AbstractURL && isResultRelevant(cleanQuery, data.Heading, data.AbstractText, data.AbstractURL)) {
        addResult({
          title: data.Heading || cleanQuery,
          snippet: data.AbstractText,
          url: data.AbstractURL,
          domain: 'duckduckgo.com',
        });
      }
      if (Array.isArray(data.RelatedTopics)) {
        for (const topic of data.RelatedTopics) {
          if (topic.Text && topic.FirstURL && isResultRelevant(cleanQuery, topic.Text, topic.Text, topic.FirstURL)) {
            addResult({
              title: topic.Text.split(' - ')[0] || cleanQuery,
              snippet: topic.Text,
              url: topic.FirstURL,
              domain: 'duckduckgo.com',
            });
            if (collectedResults.length >= 6) break;
          }
        }
      }
    }
  } catch (iaErr) {
    logger.warn({ error: iaErr.message }, 'DuckDuckGo Instant Answer tier skipped');
  }

  return {
    query: cleanQuery,
    source: collectedResults.length > 0 ? (collectedResults[0].domain || 'Live Web') : 'Web Search',
    resultsCount: collectedResults.length,
    results: collectedResults.slice(0, 6),
  };
}

/**
 * Gemini-compatible Function Declarations for NexAI Agent Tools.
 */
export const TOOL_DECLARATIONS = {
  web_search: {
    name: 'web_search',
    description:
      'Search the web for up-to-date facts, current events, technical documentation, websites, and news.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'The search query or keywords to look up on the web',
        },
      },
      required: ['query'],
    },
  },
  fetch_url: {
    name: 'fetch_url',
    description:
      'Extract and read the clean text content, title, and body of any specific web URL or website link.',
    parameters: {
      type: 'OBJECT',
      properties: {
        url: {
          type: 'STRING',
          description: 'The full HTTP or HTTPS webpage URL to fetch and read',
        },
      },
      required: ['url'],
    },
  },
  workspace_search: {
    name: 'workspace_search',
    description:
      "Search the user's project sources, files, and uploaded documents for relevant technical and domain knowledge.",
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Keywords or search topic to look for in uploaded project files',
        },
      },
      required: ['query'],
    },
  },
  memory_search: {
    name: 'memory_search',
    description:
      "Search the user's persistent cross-chat memory facts and personal preferences.",
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'The query describing the user preference or fact to retrieve',
        },
      },
      required: ['query'],
    },
  },
  save_to_library: {
    name: 'save_to_library',
    description:
      "Save an important note, document, or research synthesis directly into the user's personal Library.",
    parameters: {
      type: 'OBJECT',
      properties: {
        title: {
          type: 'STRING',
          description: 'Title of the library item',
        },
        content: {
          type: 'STRING',
          description: 'Markdown formatted content of the note or document',
        },
        type: {
          type: 'STRING',
          description: 'Type of item: "note" or "document"',
        },
        tags: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'Tags for categorization and search',
        },
      },
      required: ['title', 'content'],
    },
  },
  generate_image: {
    name: 'generate_image',
    description:
      'Generate a high-quality AI image from a descriptive text prompt using free-tier image models (Cloudflare Workers AI FLUX.2 Klein / NVIDIA NIM FLUX). Use whenever the user asks to create, draw, design, illustrate, or generate an image, picture, poster, logo, or visual artwork.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description:
            'A rich, vivid visual prompt describing the subject, composition, lighting, colors, and style (3 to 1000 chars).',
        },
        aspectRatio: {
          type: 'STRING',
          description:
            'Optional aspect ratio: "1:1" (square, default), "16:9" (landscape), "9:16" (portrait), "4:3" (standard), "3:4" (vertical), or "1:1-fast" (512px fast square).',
        },
      },
      required: ['prompt'],
    },
  },
};

/**
 * Builds the Gemini tools array based on enabled tool identifiers.
 * Supports:
 * - 'web_search': Native Gemini Google Search grounding
 * - 'code_execution': Native Gemini Python code execution
 * - 'fetch_url', 'workspace_search', 'memory_search': NexAI custom tool functions
 *
 * @param {string[]} [enabledToolNames=[]]
 * @returns {Array<Record<string, any>>}
 */
export function buildGeminiToolsConfig(enabledToolNames = []) {
  if (!Array.isArray(enabledToolNames) || enabledToolNames.length === 0) {
    return [];
  }

  const tools = [];
  const functionDeclarations = [];

  for (const name of enabledToolNames) {
    if (name === 'code_execution') {
      tools.push({ codeExecution: {} });
    } else if (name === 'google_search') {
      tools.push({ googleSearch: {} });
    } else if (TOOL_DECLARATIONS[name]) {
      functionDeclarations.push(TOOL_DECLARATIONS[name]);
    }
  }

  if (functionDeclarations.length > 0) {
    tools.push({ functionDeclarations });
  }

  return tools;
}

/**
 * Executes a tool called by the agent model.
 *
 * @param {string} name - Name of the function/tool
 * @param {Record<string, any>} args - Arguments passed by the model
 * @param {Object} context - Execution context { userId, projectId }
 * @returns {Promise<Record<string, any>>}
 */
export async function executeAgentTool(name, args = {}, context = {}) {
  const { userId, projectId } = context;

  logger.info({ tool: name, args, userId }, 'Agent executing tool call');

  try {
    switch (name) {
      case 'web_search': {
        const query = args.query?.trim() || '';
        if (!query) {
          return { error: 'Search query is required' };
        }
        return await performWebSearch(query);
      }

      case 'fetch_url': {
        const url = args.url?.trim();
        if (!url || !isValidUrl(url)) {
          return {
            error: `Invalid URL provided: "${args.url}". Must be a valid http or https URL.`,
          };
        }
        const scraped = await extractLinkContent(url);
        return {
          url: scraped.url,
          title: scraped.title,
          description: scraped.description,
          content: (scraped.content || '').slice(0, 4000), // bounded for context window
        };
      }

      case 'workspace_search': {
        const query = args.query?.trim() || '';
        if (!query) {
          return { error: 'Search query is required' };
        }

        const matches = [];
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');

        // 1. Search in current project sources if projectId is present
        if (projectId && userId) {
          const project = await Project.findOne({ _id: projectId, userId }).lean();
          if (project?.sources && project.sources.length > 0) {
            for (const source of project.sources) {
              const srcContent = source.content || '';
              if (
                source.name.toLowerCase().includes(query.toLowerCase()) ||
                srcContent.toLowerCase().includes(query.toLowerCase())
              ) {
                // Find matching snippet
                const lowerIdx = srcContent.toLowerCase().indexOf(query.toLowerCase());
                const start = Math.max(0, lowerIdx - 150);
                const snippet = srcContent.slice(start, start + 500);
                matches.push({
                  sourceName: source.name,
                  type: 'project_source',
                  snippet: snippet.trim() || srcContent.slice(0, 300),
                });
              }
            }
          }
        }

        // 2. Search in user Documents (sections.body)
        if (userId && matches.length < 5) {
          const docs = await Document.find({
            userId,
            $or: [{ title: regex }, { 'sections.body': regex }],
          })
            .limit(3)
            .lean();

          for (const doc of docs) {
            const matchedSection = doc.sections?.find(
              (s) => s.body && regex.test(s.body),
            );
            matches.push({
              sourceName: doc.title,
              type: 'document',
              snippet: (matchedSection?.body || doc.sections?.[0]?.body || '').slice(0, 300),
            });
          }
        }

        // 3. Search in user Library Items (notes, documents, links)
        if (userId && matches.length < 5) {
          const libItems = await LibraryItem.find({
            userId,
            $or: [{ title: regex }, { content: regex }, { summary: regex }],
          })
            .limit(3)
            .lean();

          for (const item of libItems) {
            matches.push({
              sourceName: item.title,
              type: `library_${item.type || 'note'}`,
              snippet: (item.summary || item.content || '').slice(0, 300),
            });
          }
        }

        return {
          query,
          matchCount: matches.length,
          results: matches.slice(0, 6),
        };
      }

      case 'save_to_library': {
        if (!userId) {
          return { error: 'User must be authenticated to save items to library' };
        }
        const { title, content, type = 'note', tags = [] } = args;
        if (!title || !content) {
          return { error: 'Both title and content are required' };
        }
        const item = await LibraryItem.create({
          userId,
          title: title.trim(),
          content: content.trim(),
          summary: content.slice(0, 180).trim() + (content.length > 180 ? '...' : ''),
          type: type === 'document' ? 'document' : 'note',
          tags: Array.isArray(tags) ? tags : ['ai-saved'],
        });
        return {
          success: true,
          message: `Saved "${item.title}" to Library`,
          itemId: item._id,
        };
      }

      case 'memory_search': {
        const query = args.query?.trim() || '';
        if (!userId || !query) {
          return { results: [] };
        }
        const memories = await memoryService.getRelevantMemories({
          userId,
          query,
          limit: 5,
        });
        return {
          query,
          memories: memories.map((m) => m.fact || m),
        };
      }

      case 'generate_image': {
        if (!userId) {
          return { error: 'User must be authenticated to generate images' };
        }
        const prompt = args.prompt?.trim();
        if (!prompt || prompt.length < 3) {
          return { error: 'Image prompt must be at least 3 characters long' };
        }
        const validRatios = ['1:1', '1:1-fast', '16:9', '9:16', '4:3', '3:4'];
        // Explicit ratio selected via the Chat '+' picker always takes precedence over model-guessed args
        const aspectRatio =
          context.explicitImageRatio && validRatios.includes(context.imageAspectRatio)
            ? context.imageAspectRatio
            : validRatios.includes(args.aspectRatio)
              ? args.aspectRatio
              : validRatios.includes(context.imageAspectRatio)
                ? context.imageAspectRatio
                : '1:1';
        const validProviders = ['auto', 'cloudflare', 'nvidia', 'gemini'];
        const provider = validProviders.includes(context.imageProvider)
          ? context.imageProvider
          : 'auto';
        const { image } = await imageGenService.generateAndStore({
          userId,
          prompt: prompt.slice(0, 1000),
          aspectRatio,
          provider,
          chatId: context.chatId || null,
        });
        return {
          success: true,
          image: {
            imageId: image._id.toString(),
            prompt: image.prompt,
            url: image.url,
            provider: image.provider,
            model: image.model,
            aspectRatio: image.aspectRatio,
            width: image.width,
            height: image.height,
            mimeType: image.mimeType,
            seed: image.seed,
            fallbackFrom: image.fallbackFrom,
            libraryItemId: image.libraryItemId ? image.libraryItemId.toString() : null,
          },
        };
      }

      default:
        logger.warn({ tool: name }, 'Unknown agent tool requested');
        return { error: `Tool "${name}" is not recognized or supported.` };
    }
  } catch (err) {
    logger.error({ error: err.message, tool: name }, 'Error executing agent tool');
    return {
      error: `Failed to execute tool ${name}: ${err.message}`,
    };
  }
}
