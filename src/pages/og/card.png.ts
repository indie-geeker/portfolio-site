import type { APIRoute } from "astro";
import sharp from "sharp";
import { getPublicSiteSettings } from "../../lib/server/settings";
import { resolveThemeTokens } from "../../lib/content/settings";

export const prerender = false;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapText(text: string, maxUnits: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current = "";
  let units = 0;

  for (const ch of Array.from(text.trim())) {
    if (ch === "\n") {
      if (current) lines.push(current);
      current = "";
      units = 0;
      if (lines.length >= maxLines) break;
      continue;
    }
    const w = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 1.85 : 1;
    if (units + w > maxUnits && current.length > 0) {
      // Break nicely at spaces for Latin text
      const spaceIdx = current.lastIndexOf(" ");
      if (spaceIdx > current.length * 0.45 && w === 1) {
        lines.push(current.slice(0, spaceIdx));
        current = current.slice(spaceIdx + 1) + ch;
        units = current.length;
      } else {
        lines.push(current);
        current = ch;
        units = w;
      }
      if (lines.length >= maxLines) break;
    } else {
      current += ch;
      units += w;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && text.length > lines.join("").length + 2) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+$/, "") + "…";
  }
  return lines.length > 0 ? lines : ["indiegeeker"];
}

export const GET: APIRoute = async ({ url }) => {
  const settings = getPublicSiteSettings();
  const tokens = resolveThemeTokens(settings.theme);
  const lang = url.searchParams.get("lang") === "zh" ? "zh" : "en";
  const rawTitle = (
    url.searchParams.get("title") ||
    (lang === "zh" ? settings.profile.brandZh : settings.profile.brandEn)
  ).slice(0, 100);
  const rawSub = (
    url.searchParams.get("sub") ||
    (lang === "zh"
      ? settings.profile.heroEyebrowZh
      : settings.profile.heroEyebrowEn)
  ).slice(0, 90);

  const brand =
    lang === "zh"
      ? `${settings.profile.brandZh} · ${settings.profile.brandEn}`
      : settings.profile.brandEn;
  const host = (url.hostname || "indiegeeker.com").toUpperCase();

  const lines = wrapText(rawTitle, 24, 3);
  const fontSize = lines.length >= 3 ? 56 : lines.length === 2 ? 66 : 74;
  const startY = lines.length >= 3 ? 255 : lines.length === 2 ? 280 : 325;
  const lineHeight = Math.round(fontSize * 1.18);

  const titleSvg = lines
    .map(
      (line, i) =>
        `<text x="88" y="${startY + i * lineHeight}" font-family="system-ui, -apple-system, 'PingFang SC', 'Noto Sans SC', sans-serif" font-size="${fontSize}" font-weight="700" fill="${tokens.darkInk}" letter-spacing="-1.5">${escapeXml(line)}</text>`,
    )
    .join("");

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.2" fill="rgba(255,255,255,0.09)" />
    </pattern>
    <radialGradient id="glow" cx="85%" cy="18%" r="55%">
      <stop offset="0%" stop-color="${tokens.accent}" stop-opacity="0.24" />
      <stop offset="100%" stop-color="${tokens.dark}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="${tokens.dark}" />
  <rect width="1200" height="630" fill="url(#dots)" />
  <rect width="1200" height="630" fill="url(#glow)" />
  <rect x="44" y="44" width="1112" height="542" rx="28" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.5" />

  <!-- Decorative signature "/" watermark -->
  <text x="980" y="510" font-family="ui-monospace, Menlo, monospace" font-size="380" font-weight="700" fill="${tokens.accent}" opacity="0.16">/</text>

  <!-- Header bar -->
  <text x="88" y="122" font-family="ui-monospace, Menlo, monospace" font-size="24" font-weight="700" fill="${tokens.accent}">/</text>
  <text x="114" y="122" font-family="system-ui, -apple-system, 'PingFang SC', sans-serif" font-size="22" font-weight="700" fill="${tokens.darkInk}">${escapeXml(brand)}</text>
  <text x="1112" y="120" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="16" fill="${tokens.darkMuted}" letter-spacing="2">${escapeXml(host)}</text>

  <!-- Title -->
  ${titleSvg}

  <!-- Bottom rule & subtitle -->
  <line x1="88" y1="510" x2="1112" y2="510" stroke="rgba(255,255,255,0.14)" stroke-width="1" />
  <circle cx="96" cy="548" r="5" fill="${tokens.accent}" />
  <text x="114" y="554" font-family="ui-monospace, Menlo, monospace" font-size="17" fill="${tokens.darkMuted}" letter-spacing="1.4">${escapeXml(rawSub)}</text>
</svg>`.trim();

  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 8 }).toBuffer();

  return new Response(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
