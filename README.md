# `@sheydin/oklch-contrast`

Zero-dependency TypeScript library for **OKLCH ↔ sRGB conversion**, **binary-search sRGB gamut clamping** (preserving perceptual hue), and **multi-background WCAG 2.2 contrast solving**.

Extracted from the interactive [**DESIGN.md & WCAG 2.2 Focus Token Generator**](https://sheydin.com/tools/design-md) built by [Sheydin Studio](https://sheydin.com).

## Why OKLCH + Binary Search Instead of HSL?

Adjusting lightness in HSL distorts perceived hue and contrast because HSL treats yellow (`#f59e0b`, relative luminance `0.48`) and blue (`#2563eb`, relative luminance `0.14`) as nearly identical lightness. Worse, naively clamping out-of-gamut OKLCH colors per RGB channel shifts blue toward purple and amber toward muddy brown.

`@sheydin/oklch-contrast` solves both problems in ~250 lines with **zero runtime dependencies**:

1. **18-step binary-search chroma clamping (`oklchToHex`):** Keeps perceptual lightness `L` and hue `H` fixed while reducing chroma `C` strictly onto the sRGB gamut boundary.
2. **20-step dual-direction lightness solver (`findAccessibleColor`):** Finds the minimum `|ΔL|` color in OKLCH space that satisfies your target WCAG 2.2 contrast ratio against **multiple surface backgrounds simultaneously** (e.g., `#ffffff` base surface *and* `#f4f6f8` subtle card/toolbar surface).

## Installation

```bash
npm install @sheydin/oklch-contrast
```

Works in Node.js (ESM & CommonJS), browsers, Edge runtimes, and Deno/Bun with zero dependencies.

## Quick Start

```ts
import {
  WCAG_THRESHOLDS,
  auditContrast,
  contrastRatio,
  findAccessibleColor,
  formatOklch,
} from "@sheydin/oklch-contrast";

// 1. Solve a brand color across BOTH white and subtle gray cards (WCAG 2.2 AA 4.5:1)
const accessibleAmber = findAccessibleColor(
  "#f59e0b",
  ["#ffffff", "#f4f6f8"],
  WCAG_THRESHOLDS.AA_NORMAL_TEXT,
);
// -> "#b05f00" (passes >= 4.50:1 on both #ffffff and #f4f6f8 while keeping amber hue)

// 2. Audit a focus ring against WCAG 2.2 SC 2.4.13 Focus Appearance (3:1 across surfaces)
const focusReport = auditContrast(
  "#60a5fa",
  ["#ffffff", "#f4f6f8"],
  WCAG_THRESHOLDS.AAA_FOCUS_APPEARANCE,
);
console.log(focusReport);
/*
{
  foreground: '#60a5fa',
  minRequiredRatio: 3,
  worstRatio: 2.31...,
  passes: false,
  suggestedHex: '#2f7de1',
  backgrounds: [
    { background: '#ffffff', ratio: 2.54..., passes: false },
    { background: '#f4f6f8', ratio: 2.31..., passes: false }
  ]
}
*/

// 3. Format CSS Color 4 OKLCH token for Tailwind CSS v4 @theme
console.log(formatOklch(accessibleAmber!));
// -> "oklch(0.518 0.130 62.6)"
```

## API Reference

| Function / Constant | Description |
| --- | --- |
| `contrastRatio(hexA, hexB)` | Computes WCAG 2.1 / 2.2 contrast ratio (`1` to `21`). |
| `findAccessibleColor(sourceHex, backgrounds, minRatio?)` | Returns the closest hue-preserving sRGB hex meeting `minRatio` (default `4.5`) across all `backgrounds`, or `null` if impossible. |
| `auditContrast(foregroundHex, backgrounds, minRatio?)` | Returns per-background ratios, `worstRatio`, `passes`, and `suggestedHex`. |
| `hexToOklch(hex)` | Converts 3- or 6-digit sRGB hex to `{ l, c, h }` (`l` in `0..1`, `h` in `0..360`). |
| `oklchToHex({ l, c, h })` | Converts OKLCH to `#rrggbb` with 18-step binary-search sRGB chroma clamping. |
| `formatOklch(hex)` | Formats `#rrggbb` as CSS Color 4 `oklch(L C H)`. |
| `deriveHoverHex(hex)` | Derives a deterministic `±0.08 L` hover token in OKLCH space. |
| `relativeLuminance(hex)` | Computes linearized sRGB relative luminance (`0` to `1`). |
| `normalizeHex(raw)` | Normalizes `#rgb` / `rrggbb` to lowercase `#rrggbb`, or `null` if invalid. |
| `WCAG_THRESHOLDS` | `{ AA_NORMAL_TEXT: 4.5, AA_LARGE_TEXT: 3, AA_UI_COMPONENT: 3, AAA_NORMAL_TEXT: 7, AAA_LARGE_TEXT: 4.5, AAA_FOCUS_APPEARANCE: 3 }`. |

## Related Resources

- **Interactive Playground & `DESIGN.md` / Tailwind v4 `@theme` Exporter:** [sheydin.com/tools/design-md](https://sheydin.com/tools/design-md)
- **Technical Write-up:** [Why HSL Breaks Brand Colors Under WCAG 2.2 — and How OKLCH Binary Search Fixes It](https://dev.to/sheydin/why-hsl-breaks-brand-colors-under-wcag-22-and-how-oklch-binary-search-fixes-it-19a5)
- **Author:** [André Sheydin — Sheydin Studio (Cologne)](https://sheydin.com)

## License

MIT © [André Sheydin (Sheydin Studio)](https://sheydin.com)
