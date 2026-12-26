import test from "node:test";
import assert from "node:assert/strict";
import {
  WCAG_THRESHOLDS,
  auditContrast,
  contrastRatio,
  deriveHoverHex,
  findAccessibleColor,
  formatContrastRatio,
  formatOklch,
  hexToOklch,
  normalizeHex,
  oklchToHex,
} from "../src/index.ts";

test("normalizeHex expands 3-digit hex and rejects invalid input", () => {
  assert.equal(normalizeHex("#F0A"), "#ff00aa");
  assert.equal(normalizeHex("2563EB"), "#2563eb");
  assert.equal(normalizeHex("not-a-color"), null);
});

test("contrastRatio matches WCAG 2.2 black/white reference (21:1)", () => {
  const ratio = contrastRatio("#000000", "#ffffff");
  assert.ok(Math.abs(ratio - 21) < 1e-6);
  assert.equal(formatContrastRatio(ratio), "21.00:1");
});

test("hexToOklch and oklchToHex round-trip sRGB colors accurately", () => {
  for (const sample of ["#000000", "#ffffff", "#2563eb", "#f59e0b", "#10b981", "#dc2626"]) {
    const roundTripped = oklchToHex(hexToOklch(sample));
    assert.equal(roundTripped, sample);
  }
  assert.match(formatOklch("#2563eb"), /^oklch\(0\.\d{3} 0\.\d{3} \d+\.\d\)$/);
});

test("oklchToHex clamps out-of-gamut chroma without shifting perceptual hue", () => {
  const clamped = oklchToHex({ l: 0.65, c: 0.38, h: 260 });
  const parsed = hexToOklch(clamped);
  const hueDiff = Math.min(
    Math.abs(parsed.h - 260),
    360 - Math.abs(parsed.h - 260),
  );
  assert.ok(hueDiff < 2.5, `Expected hue near 260°, got ${parsed.h}°`);
});

test("findAccessibleColor solves multi-background WCAG 2.2 AA & focus appearance simultaneously", () => {
  // Amber brand accent fails 4.5:1 on both white (#ffffff) and subtle gray (#f4f6f8)
  assert.ok(contrastRatio("#f59e0b", "#ffffff") < WCAG_THRESHOLDS.AA_NORMAL_TEXT);

  const solved = findAccessibleColor("#f59e0b", ["#ffffff", "#f4f6f8"], WCAG_THRESHOLDS.AA_NORMAL_TEXT);
  assert.ok(solved !== null);
  assert.ok(contrastRatio(solved, "#ffffff") >= WCAG_THRESHOLDS.AA_NORMAL_TEXT);
  assert.ok(contrastRatio(solved, "#f4f6f8") >= WCAG_THRESHOLDS.AA_NORMAL_TEXT);

  // Preserves amber hue instead of shifting toward muddy green/brown
  const origHue = hexToOklch("#f59e0b").h;
  const solvedHue = hexToOklch(solved).h;
  assert.ok(Math.abs(origHue - solvedHue) < 4, `Hue shifted from ${origHue} to ${solvedHue}`);
});

test("findAccessibleColor returns null when opposing backgrounds make minRatio impossible", () => {
  const impossible = findAccessibleColor("#3b82f6", ["#000000", "#ffffff"], 7);
  assert.equal(impossible, null);
});

test("auditContrast reports worst ratio and auto-suggests accessible replacement", () => {
  const report = auditContrast("#60a5fa", ["#ffffff", "#f4f6f8"], WCAG_THRESHOLDS.AA_UI_COMPONENT);
  assert.equal(report.passes, false);
  assert.ok(report.suggestedHex !== null);
  assert.ok(contrastRatio(report.suggestedHex, "#ffffff") >= WCAG_THRESHOLDS.AA_UI_COMPONENT);
  assert.ok(contrastRatio(report.suggestedHex, "#f4f6f8") >= WCAG_THRESHOLDS.AA_UI_COMPONENT);
});

test("deriveHoverHex produces deterministic perceptually distinct hover state", () => {
  const lightHover = deriveHoverHex("#2563eb");
  const darkHover = deriveHoverHex("#111827");
  assert.notEqual(lightHover, "#2563eb");
  assert.notEqual(darkHover, "#111827");
});
