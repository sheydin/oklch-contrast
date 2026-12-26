export interface RgbColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface OklchColor {
  l: number; // 0..1
  c: number; // 0..0.4
  h: number; // 0..360
}

export interface BackgroundContrastDetail {
  background: string;
  ratio: number;
  passes: boolean;
}

export interface ContrastAuditResult {
  foreground: string;
  minRequiredRatio: number;
  worstRatio: number;
  passes: boolean;
  suggestedHex: string | null;
  backgrounds: BackgroundContrastDetail[];
}

export const WCAG_THRESHOLDS = {
  AA_NORMAL_TEXT: 4.5,
  AA_LARGE_TEXT: 3,
  AA_UI_COMPONENT: 3,
  AAA_NORMAL_TEXT: 7,
  AAA_LARGE_TEXT: 4.5,
  AAA_FOCUS_APPEARANCE: 3,
} as const;

export function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(trimmed)) {
    const expanded = trimmed
      .split("")
      .map((ch) => `${ch}${ch}`)
      .join("")
      .toLowerCase();
    return `#${expanded}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toLowerCase()}`;
  }
  return null;
}

function requireValidHex(raw: string, label: string = "hex color"): string {
  const normalized = normalizeHex(raw);
  if (!normalized) {
    throw new TypeError(
      `Invalid ${label}: "${raw}". Expected a 3- or 6-digit sRGB hex string (e.g. "#2563eb").`,
    );
  }
  return normalized;
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = requireValidHex(hex);
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function srgbChannelToLinear(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function linearChannelToSrgb(linear: number): number {
  const clamped = Math.max(0, Math.min(1, linear));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function formatContrastRatio(ratio: number): string {
  return `${ratio.toFixed(2)}:1`;
}

export function hexToOklch(hex: string): OklchColor {
  const { r, g, b } = hexToRgb(hex);
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bLab = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const C = Math.hypot(a, bLab);
  let H = (Math.atan2(bLab, a) * 180) / Math.PI;
  if (H < 0) H += 360;

  return {
    l: Math.max(0, Math.min(1, L)),
    c: C < 1e-6 ? 0 : C,
    h: C < 1e-6 ? 0 : H,
  };
}

function oklchToLinearRgbRaw({ l: L, c: C, h: H }: OklchColor): [number, number, number] {
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [r, g, bl];
}

function isInSrgbGamut([r, g, b]: [number, number, number]): boolean {
  const eps = 1e-5;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

/**
 * Converts OKLCH to sRGB hex with 18-step binary-search chroma clamping
 * so perceptual hue stays stable instead of clipping individual RGB channels.
 */
export function oklchToHex(color: OklchColor): string {
  const L = Math.max(0, Math.min(1, color.l));
  const H = ((color.h % 360) + 360) % 360;
  let C = Math.max(0, color.c);

  let rgbLinear = oklchToLinearRgbRaw({ l: L, c: C, h: H });
  if (!isInSrgbGamut(rgbLinear)) {
    let low = 0;
    let high = C;
    for (let i = 0; i < 18; i += 1) {
      const mid = (low + high) / 2;
      if (isInSrgbGamut(oklchToLinearRgbRaw({ l: L, c: mid, h: H }))) {
        low = mid;
      } else {
        high = mid;
      }
    }
    C = low;
    rgbLinear = oklchToLinearRgbRaw({ l: L, c: C, h: H });
  }

  return rgbToHex({
    r: linearChannelToSrgb(rgbLinear[0]) * 255,
    g: linearChannelToSrgb(rgbLinear[1]) * 255,
    b: linearChannelToSrgb(rgbLinear[2]) * 255,
  });
}

export function formatOklch(hex: string): string {
  const { l, c, h } = hexToOklch(hex);
  return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${c < 0.001 ? "0" : h.toFixed(1)})`;
}

/**
 * Finds the perceptually closest sRGB hex color (preserving OKLCH hue) that meets
 * `minRatio` against every background in `backgrounds` simultaneously — including
 * interior lightness bands when `backgrounds` mixes dark and light surfaces.
 * Returns null when inputs are invalid or no lightness value can satisfy all backgrounds.
 */
export function findAccessibleColor(
  sourceHex: string,
  backgrounds: ReadonlyArray<string>,
  minRatio: number = WCAG_THRESHOLDS.AA_NORMAL_TEXT,
): string | null {
  const normalizedSource = normalizeHex(sourceHex);
  if (!normalizedSource || backgrounds.length === 0) return null;

  const normalizedBgs: string[] = [];
  for (const bg of backgrounds) {
    const norm = normalizeHex(bg);
    if (!norm) return null;
    normalizedBgs.push(norm);
  }

  const passesAll = (candidate: string) =>
    normalizedBgs.every((bg) => contrastRatio(candidate, bg) >= minRatio);

  if (passesAll(normalizedSource)) return normalizedSource;

  const base = hexToOklch(normalizedSource);
  const candidates: Array<{ hex: string; deltaL: number }> = [];
  const SAMPLE_STEPS = 64;

  // Find nearest feasible darker anchor L in [0, base.l)
  let darkAnchor: number | null = null;
  for (let step = SAMPLE_STEPS; step >= 0; step -= 1) {
    const sampleL = (base.l * step) / SAMPLE_STEPS;
    if (sampleL < base.l && passesAll(oklchToHex({ ...base, l: sampleL }))) {
      darkAnchor = sampleL;
      break;
    }
  }
  if (darkAnchor !== null) {
    let low = darkAnchor;
    let high = base.l;
    for (let i = 0; i < 20; i += 1) {
      const mid = (low + high) / 2;
      if (passesAll(oklchToHex({ ...base, l: mid }))) {
        low = mid;
      } else {
        high = mid;
      }
    }
    const darkHex = oklchToHex({ ...base, l: low });
    if (passesAll(darkHex)) {
      candidates.push({ hex: darkHex, deltaL: Math.abs(base.l - low) });
    }
  }

  // Find nearest feasible lighter anchor L in (base.l, 1]
  let lightAnchor: number | null = null;
  for (let step = 1; step <= SAMPLE_STEPS; step += 1) {
    const sampleL = base.l + ((1 - base.l) * step) / SAMPLE_STEPS;
    if (sampleL > base.l && passesAll(oklchToHex({ ...base, l: sampleL }))) {
      lightAnchor = sampleL;
      break;
    }
  }
  if (lightAnchor !== null) {
    let low = base.l;
    let high = lightAnchor;
    for (let i = 0; i < 20; i += 1) {
      const mid = (low + high) / 2;
      if (passesAll(oklchToHex({ ...base, l: mid }))) {
        high = mid;
      } else {
        low = mid;
      }
    }
    const lightHex = oklchToHex({ ...base, l: high });
    if (passesAll(lightHex)) {
      candidates.push({ hex: lightHex, deltaL: Math.abs(high - base.l) });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.deltaL - b.deltaL);
  return candidates[0].hex;
}

/**
 * Audits a foreground hex color against one or more surface backgrounds and returns
 * per-background ratios, overall pass/fail status, and the closest hue-preserving OKLCH fix.
 * Throws TypeError if `foregroundHex` or any background is not a valid 3- or 6-digit hex string.
 */
export function auditContrast(
  foregroundHex: string,
  backgrounds: ReadonlyArray<string>,
  minRatio: number = WCAG_THRESHOLDS.AA_NORMAL_TEXT,
): ContrastAuditResult {
  const normalizedFg = requireValidHex(foregroundHex, "foregroundHex");
  const normalizedBgs = backgrounds.map((rawBg, index) =>
    requireValidHex(rawBg, `backgrounds[${index}]`),
  );

  const details: BackgroundContrastDetail[] = normalizedBgs.map((bg) => {
    const ratio = contrastRatio(normalizedFg, bg);
    return {
      background: bg,
      ratio,
      passes: ratio >= minRatio,
    };
  });

  const worstRatio =
    details.length === 0 ? 0 : Math.min(...details.map((item) => item.ratio));
  const passes = details.length > 0 && details.every((item) => item.passes);

  return {
    foreground: normalizedFg,
    minRequiredRatio: minRatio,
    worstRatio,
    passes,
    suggestedHex: passes
      ? normalizedFg
      : findAccessibleColor(normalizedFg, normalizedBgs, minRatio),
    backgrounds: details,
  };
}

export function deriveHoverHex(hex: string): string {
  const oklch = hexToOklch(hex);
  const nextL = oklch.l > 0.35 ? Math.max(0.08, oklch.l - 0.08) : Math.min(0.92, oklch.l + 0.08);
  return oklchToHex({ ...oklch, l: nextL });
}
