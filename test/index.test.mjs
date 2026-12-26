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
  hexToRgb,
  normalizeHex,
  oklchToHex,
} from "../src/index.ts";

test("normalizeHex expands 3-digit hex and rejects invalid input", () => {
  assert.equal(normalizeHex("#F0A"), "#ff00aa");
  assert.equal(normalizeHex("2563EB"), "#2563eb");
  assert.equal(normalizeHex("#ffffffcc"), null);
  assert.equal(normalizeHex("not-a-color"), null);
});

test("hexToRgb, contrastRatio, and auditContrast throw TypeError instead of false 21:1 PASS on invalid hex", () => {
  assert.throws(() => hexToRgb("rgb(255,255,255)"), TypeError);
  assert.throws(() => contrastRatio("not-a-hex", "#ffffff"), TypeError);
  assert.throws(() => auditContrast("not-a-hex", ["#ffffff"]), TypeError);
  assert.throws(() => auditContrast("#2563eb", ["#ffffff", "also-invalid"]), TypeError);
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
  assert.ok(contrastRatio("#f59e0b", "#ffffff") < WCAG_THRESHOLDS.AA_NORMAL_TEXT);

  const solved = findAccessibleColor("#f59e0b", ["#ffffff", "#f4f6f8"], WCAG_THRESHOLDS.AA_NORMAL_TEXT);
  assert.ok(solved !== null);
  assert.ok(contrastRatio(solved, "#ffffff") >= WCAG_THRESHOLDS.AA_NORMAL_TEXT);
  assert.ok(contrastRatio(solved, "#f4f6f8") >= WCAG_THRESHOLDS.AA_NORMAL_TEXT);

  const origHue = hexToOklch("#f59e0b").h;
  const solvedHue = hexToOklch(solved).h;
  assert.ok(Math.abs(origHue - solvedHue) < 4, `Hue shifted from ${origHue} to ${solvedHue}`);
});

test("findAccessibleColor solves interior lightness bands across mixed dark and light backgrounds", () => {
  // Light blue (#93c5fd) fails 3:1 against white (#ffffff), while L=0 fails against dark (#1e2226)
  const solved = findAccessibleColor("#93c5fd", ["#1e2226", "#ffffff"], WCAG_THRESHOLDS.AAA_FOCUS_APPEARANCE);
  assert.ok(solved !== null, "Expected interior mid-tone blue to satisfy 3:1 against both #1e2226 and #ffffff");
  assert.ok(contrastRatio(solved, "#1e2226") >= 3);
  assert.ok(contrastRatio(solved, "#ffffff") >= 3);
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
