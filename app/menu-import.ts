/*
 * "Rasmdan menyu yuklash" — reading a printed menu from 1–5 photos (app/api/manage/menu-import/route.ts).
 * Pure helpers (no I/O): the prompt and structured-output schema for Gemini Vision (or the OpenAI fallback),
 * a strict price parser for Uzbek / Russian / English menus ("45 000", "45.000", "45 ming", "45k", "45 тыс"),
 * category mapping onto the restaurant's menu sections, and the clean-up of the model's answer.
 */
export const CATEGORIES = ['Issiq taomlar', 'Birinchi taomlar', 'Salatlar', 'Shashlik', 'Fastfood', 'Pitsa', 'Garnirlar', 'Non va pishiriqlar', 'Desertlar', 'Issiq ichimliklar', 'Ichimliklar', 'Boshqalar'];
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BASE64 = 2_800_000; // one compressed photo (≤ 1600 px, quality 0.8) is far below this
export const MAX_ITEMS = 200;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const ALIASES: [RegExp, string][] = [
  [/^(issiq|asosiy|ikkinchi)\s*taom|^main|^hot\s*dish|^горяч|^основн|^вторые|^блюда/i, 'Issiq taomlar'],
  [/^(birinchi|sho['‘’ʻ]?rva|suyuq)|^soup|^суп|^первые/i, 'Birinchi taomlar'],
  [/^salat|^salad|^салат|^закуск|^appetizer|^starter/i, 'Salatlar'],
  [/shashl|kabob|kebab|шашлык|кебаб|grill|гриль|мангал/i, 'Shashlik'],
  [/fast\s*food|fastfood|фастфуд|burger|бургер|lavash|лаваш|shaurma|шаурм|hot\s*dog/i, 'Fastfood'],
  [/pizz|pitsa|пицц/i, 'Pitsa'],
  [/garnir|side|гарнир/i, 'Garnirlar'],
  [/non|bread|хлеб|выпечк|pishiriq|somsa|самса|bakery/i, 'Non va pishiriqlar'],
  [/desert|dessert|десерт|shirinlik|sweet|торт|cake/i, 'Desertlar'],
  [/^(issiq ichimlik|choy|qahva|kofe)|hot\s*drink|^tea|^coffee|горячие напит|^чай|^кофе/i, 'Issiq ichimliklar'],
  [/ichimlik|drink|beverage|напит|sharbat|juice|сок|limonad|лимонад|kola|cola|suv|water|вода|bar\b|бар/i, 'Ichimliklar'],
];
/** One of the menu sections: an exact match (the restaurant's own or ours), an alias, else "Boshqalar". */
export function mapCategory(raw: unknown, own: string[] = []): string {
  const v = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!v) return 'Boshqalar';
  const lower = v.toLocaleLowerCase();
  const exact = [...own, ...CATEGORIES].find((c) => c.toLocaleLowerCase() === lower);
  if (exact) return exact;
  const hit = ALIASES.find(([re]) => re.test(v));
  if (!hit) return 'Boshqalar';
  // The restaurant already has a section for it under its own name ("Ikkinchi taomlar"): keep theirs.
  return own.find((c) => ALIASES.find(([re]) => re.test(c))?.[1] === hit[1]) || hit[1];
}

/**
 * A printed price in so'm as an integer, or 0 when it cannot be read. "45 000", "45.000", "45,000", "45'000",
 * "45 000 so'm", "45 ming", "45,5 ming", "45k", "45 тыс", "1,2 mln"; a bare "45" on a menu means 45 000.
 */
export function parsePrice(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? normalize(raw) : 0;
  const s = String(raw ?? '').toLocaleLowerCase().replace(/[   ]/g, ' ').trim();
  const m = s.match(/\d[\d\s.,'’]*/);
  if (!m) return 0;
  let token = m[0].trim().replace(/[\s'’]/g, '');
  const rest = s.slice((m.index || 0) + m[0].length);
  const mult = /^\s*(mln|млн|million)/.test(rest) ? 1_000_000 : /^\s*(ming|тыс|т\.?(?![а-яё])|k(?![a-z])|к(?![а-яё])|thousand)/.test(rest) ? 1000 : 1;
  let n: number;
  if (mult > 1) n = Number(token.replace(',', '.').replace(/\.(?=.*\.)/g, ''));
  else {
    // "45.000" / "45,000" / "1.250.000": separators before groups of three digits; "45.00" / "45,5": decimals.
    if (/^\d{1,3}([.,]\d{3})+$/.test(token)) token = token.replace(/[.,]/g, '');
    else token = token.replace(/[.,]\d{1,2}$/, '').replace(/[.,]/g, '');
    n = Number(token);
  }
  return Number.isFinite(n) && n > 0 ? normalize(n * mult) : 0;
}
// Uzbek menus often print prices in thousands ("45" = 45 000 so'm); the owner checks every line anyway.
const normalize = (n: number) => {
  const v = Math.round(n < 1000 ? n * 1000 : n);
  return v > 0 && v <= 10_000_000 ? v : 0;
};

export interface ImportedDish {
  name: string;
  category: string;
  price: number;
  description: string;
}
const clean = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** The model's answer → dishes (named, priced as printed, mapped sections, no duplicates), or null if unreadable. */
export function readDishes(parsed: any, own: string[] = []): ImportedDish[] | null {
  const items = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
  const seen = new Set<string>();
  const out: ImportedDish[] = [];
  for (const it of items) {
    const name = clean(it?.name, 100).replace(/^[\s.•\-–—*·]+|[\s.…·-]+$/g, '');
    if (name.length < 2 || !/\p{L}/u.test(name)) continue;
    const price = parsePrice(it?.price_text ?? it?.price) || parsePrice(it?.price);
    const key = name.toLocaleLowerCase() + '|' + price;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, category: mapCategory(it?.category, own), price, description: clean(it?.description, 200) });
    if (out.length >= MAX_ITEMS) break;
  }
  return out.length ? out : null;
}

export function prompt(own: string[]) {
  const sections = [...new Set([...own, ...CATEGORIES])];
  return [
    'You read photos of a restaurant menu from Uzbekistan (Uzbek in Latin or Cyrillic, Russian or English).',
    'Return EVERY dish or drink printed on the photos, once, in the menu order. Do not invent, translate or merge dishes.',
    'name: the dish title exactly as printed (fix only obvious OCR noise). Skip section headings, slogans, addresses, phone numbers.',
    `category: the best match from this list: ${sections.join(', ')}. Use the printed section heading when it fits.`,
    'price_text: the price exactly as printed for that dish (e.g. "45 000", "45.000", "45 ming", "45k"); "" if none. When a dish has several sizes, use the first price.',
    'description: only a short weight / volume / ingredients line printed next to the dish (e.g. "350g", "0.5 l"); "" if none.',
    'readable: false when the photos are not a menu or the text cannot be read; then items is [].',
  ].join('\n');
}
const ITEM_PROPS = { name: { type: 'string' }, category: { type: 'string' }, price_text: { type: 'string' }, description: { type: 'string' } };
/** The structured-output schema (OpenAI strict json_schema; Gemini's responseSchema is derived from it). */
export const MENU_SCHEMA = { type: 'object', additionalProperties: false, properties: { readable: { type: 'boolean' }, items: { type: 'array', items: { type: 'object', additionalProperties: false, properties: ITEM_PROPS, required: ['name', 'category', 'price_text', 'description'] } } }, required: ['readable', 'items'] };
/** The model's text → JSON: ```json fences and text around the object are dropped; null when it is not JSON. */
export function extractJson(text: unknown): any {
  let t = String(text ?? '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const a = t.search(/[[{]/),
    b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(t.slice(a, b + 1));
  } catch {
    return null;
  }
}
/** A photo from the browser: 'data:image/jpeg;base64,…' or plain base64; the type from the prefix when present. */
export function cleanImage(i: any): { mimeType: string; data: string } | null {
  if (!i || typeof i.data !== 'string') return null;
  let data = i.data.trim(),
    mimeType = typeof i.mimeType === 'string' ? i.mimeType.toLowerCase() : '';
  const m = data.match(/^data:(image\/[a-z+.-]+);base64,/i);
  if (m) {
    mimeType = m[1].toLowerCase();
    data = data.slice(m[0].length);
  }
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  data = data.replace(/\s+/g, '');
  if (!IMAGE_TYPES.includes(mimeType) || !data || data.length > MAX_IMAGE_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  return { mimeType, data };
}

/** Gemini generateContent body: the photos inline, JSON output with a response schema. */
export function geminiBody(images: { mimeType: string; data: string }[], own: string[]) {
  const up = (o: any): any => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'type' ? String(v).toUpperCase() : up(v)])) : o);
  return {
    contents: [{ role: 'user', parts: [{ text: prompt(own) }, ...images.map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.data } }))] }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: up({ type: 'object', properties: { readable: { type: 'boolean' }, items: { type: 'array', items: { type: 'object', properties: ITEM_PROPS, required: ['name', 'category', 'price_text', 'description'] } } }, required: ['readable', 'items'] }),
    },
  };
}
/** OpenAI fallback (chat completions, strict json_schema), when no Gemini key is configured. */
export function openAiBody(model: string, images: { mimeType: string; data: string }[], own: string[]) {
  return {
    model,
    temperature: 0.1,
    store: false,
    response_format: { type: 'json_schema', json_schema: { name: 'menu', strict: true, schema: { type: 'object', additionalProperties: false, properties: { readable: { type: 'boolean' }, items: { type: 'array', items: { type: 'object', additionalProperties: false, properties: ITEM_PROPS, required: ['name', 'category', 'price_text', 'description'] } } }, required: ['readable', 'items'] } } },
    messages: [
      { role: 'system', content: prompt(own) },
      { role: 'user', content: images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mimeType};base64,${i.data}`, detail: 'high' } })) },
    ],
  };
}
