import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import {
  BINTIK_PATTERN_PRESETS,
  buildFillUnderlayForSide,
  composeBatikFillLayers,
  createSeededRng,
  generateBintikTextureLayer,
} from "@/lib/batikFillEngine";
import {
  OFFICIAL_BATIK_FILL_PALETTE,
  resolveFillPaletteForFabric,
} from "@/lib/batikFillPalette";
import {
  boxesOverlap,
  collectStrictAndMainBoxes,
  expandBox,
  getStructuralForbiddenBoxes,
  validateStrictMotifZeroRotation,
} from "@/lib/batikCollisionEngine";
import { generateBajakahIsenLayer } from "@/lib/batikIsenEngine";
import {
  generateCrossDiamondLayer,
  generateTumpalBorderLayer,
} from "@/lib/batikBorderEngine";
import { AUTO_GENERATE_PRESETS, generateExpertBatikLayout } from "@/lib/autoLayoutEngine";
import type {
  AturanPakemData,
  BatikFillLayersConfig,
  ColorPaletteData,
  MotifCatalogData,
  PolaPakaianData,
} from "@/types/bintik";

const DATA_DIR = path.resolve(process.cwd(), "data");
const polaPakaian = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "pola_pakaian.json"), "utf-8")
) as PolaPakaianData;
const motifsCatalog = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "filosofi_motif.json"), "utf-8")
) as MotifCatalogData;
const colorPalettes = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "color_palettes.json"), "utf-8")
) as ColorPaletteData;
const aturanPakem = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "aturan_pakem.json"), "utf-8")
) as AturanPakemData;

const ALLOWED_FILL_PALETTE = new Set<string>(OFFICIAL_BATIK_FILL_PALETTE);

const FULL_FILL_CONFIG: BatikFillLayersConfig = {
  enableBintikTexture: true,
  bintikPattern: "cecek_half_drop",
  enableIsenIsen: true,
  enableCrossDiamond: true,
  enableTumpalBorder: true,
  seed: 202505,
};

const DISABLED_FILL_CONFIG: BatikFillLayersConfig = {
  enableBintikTexture: false,
  bintikPattern: "cecek_half_drop",
  enableIsenIsen: false,
  enableCrossDiamond: false,
  enableTumpalBorder: false,
  seed: 202505,
};

describe("batikFillPalette — Adaptasi Multi-Warna Bebas Tabrakan", () => {
  it("memastikan seluruh 8 warna dasar menghasilkan palet resmi tanpa warna baru dan bebas bentrok kain", () => {
    for (const fc of colorPalettes.kain_dasar_benang_bintik) {
      const resolved = resolveFillPaletteForFabric(fc.hex);
      const allUsed = [
        ...resolved.bintikColors.map((b) => b.hex),
        resolved.isenPalette.primary,
        resolved.isenPalette.secondary,
        resolved.isenPalette.outline,
        resolved.isenPalette.detail,
        resolved.isenPalette.accent,
        resolved.crossColor,
        resolved.crossSecondary,
        resolved.tumpalA,
        resolved.tumpalB,
        resolved.tumpalStroke,
      ];

      for (const hex of allUsed) {
        expect(ALLOWED_FILL_PALETTE.has(hex)).toBe(true);
      }

      // Pastikan warna bintik dominan tidak meniru persis warna kain dasar
      const bintikHexes = new Set(resolved.bintikColors.map((b) => b.hex));
      if (fc.id === "merah_marun" || fc.id === "merah_berani") {
        expect(bintikHexes.has("#B91C1C")).toBe(false);
      } else if (fc.id === "hijau_rimba") {
        expect(bintikHexes.has("#166534")).toBe(false);
      } else if (fc.id === "kuning_raja") {
        expect(bintikHexes.has("#D99B1E")).toBe(false);
      } else if (fc.id === "putih_gading") {
        expect(bintikHexes.has("#F8F6F0")).toBe(false);
      } else if (fc.id === "cokelat_ulin") {
        expect(bintikHexes.has("#5C3A21")).toBe(false);
      }
    }
  });
});

describe("batikFillEngine — Lapisan Bintik, Isen Bajakah 3 Ukuran, Silang & Tumpal", () => {
  const longShirt = polaPakaian.templates.find(
    (t) => t.id === "kemeja_lengan_panjang"
  )!;
  const blackBase = colorPalettes.kain_dasar_benang_bintik.find(
    (c) => c.id === "hitam_eboni"
  )!;

  it("menghasilkan komposisi penuh 4 lapisan yang 100% deterministik untuk seed sama", () => {
    const generated = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "L",
      baseColor: blackBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: AUTO_GENERATE_PRESETS[0].motifIds,
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
      enableTumpalBorder: true,
    });

    const a = composeBatikFillLayers({
      template: longShirt,
      side: "tampak_depan",
      baseColorHex: blackBase.hex,
      fillLayersConfig: FULL_FILL_CONFIG,
      sideItems: generated.frontItems,
      motifs: motifsCatalog.motifs,
    });
    const b = composeBatikFillLayers({
      template: longShirt,
      side: "tampak_depan",
      baseColorHex: blackBase.hex,
      fillLayersConfig: FULL_FILL_CONFIG,
      sideItems: generated.frontItems,
      motifs: motifsCatalog.motifs,
    });

    expect(a.svgMarkup).toBe(b.svgMarkup);
    expect(a.bintikDotCount).toBeGreaterThan(200);
    expect(a.isenCounts.besar).toBeGreaterThan(0);
    expect(a.isenCounts.sedang).toBeGreaterThan(0);
    expect(a.isenCounts.kecil).toBeGreaterThan(0);
    expect(a.crossDiamondCount).toBeGreaterThan(10);
    expect(a.tumpalTriangleCount).toBeGreaterThan(15);

    for (const c of a.colorsUsed) {
      expect(ALLOWED_FILL_PALETTE.has(c.toUpperCase())).toBe(true);
    }
  });

  it("memastikan isen-isen Bajakah menjaga jarak aman >= 1,5 cm dari motif STRICT & zona terlarang", () => {
    const generated = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "L",
      baseColor: blackBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: [
        "batang_garing",
        "pucuk_rabung",
        "anggrek_tewu",
        "bajakah_kalalawit",
      ],
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
      enableTumpalBorder: true,
    });

    const isenRes = generateBajakahIsenLayer({
      template: longShirt,
      side: "tampak_depan",
      baseColorHex: blackBase.hex,
      sideItems: generated.frontItems,
      motifs: motifsCatalog.motifs,
      rng: createSeededRng(202505 + 709),
    });

    const pxPerCm = longShirt.calibrasi_kanvas.pxPerCm;
    const strictMarginPx = 1.5 * pxPerCm;
    const { strictBoxes } = collectStrictAndMainBoxes(
      generated.frontItems,
      motifsCatalog.motifs
    );
    const forbiddenBoxes = getStructuralForbiddenBoxes(longShirt, "tampak_depan");

    expect(strictBoxes.length).toBeGreaterThan(0);
    expect(isenRes.placedBoxes.length).toBeGreaterThan(20);

    for (const fillBox of isenRes.placedBoxes) {
      for (const sb of strictBoxes) {
        expect(boxesOverlap(fillBox, expandBox(sb, strictMarginPx - 0.05))).toBe(false);
      }
      for (const fb of forbiddenBoxes) {
        expect(boxesOverlap(fillBox, fb)).toBe(false);
      }
    }
  });

  it("memeriksa garis silang ketupat tipis bebas motif STRICT serta border tumpal kelim & manset", () => {
    const generated = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "L",
      baseColor: blackBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: AUTO_GENERATE_PRESETS[1].motifIds,
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
      enableTumpalBorder: true,
    });

    const crossRes = generateCrossDiamondLayer({
      template: longShirt,
      side: "tampak_depan",
      baseColorHex: blackBase.hex,
      sideItems: generated.frontItems,
      motifs: motifsCatalog.motifs,
    });
    expect(crossRes.strokeWidthCm).toBeGreaterThanOrEqual(0.05);
    expect(crossRes.strokeWidthCm).toBeLessThanOrEqual(0.1);
    expect(crossRes.elementCount).toBeGreaterThan(10);

    const tumpalRes = generateTumpalBorderLayer({
      template: longShirt,
      side: "tampak_depan",
      baseColorHex: blackBase.hex,
    });
    expect(tumpalRes.triangleCount).toBeGreaterThan(15);
    expect(tumpalRes.svgMarkup).toContain('fill="#B91C1C"');
    expect(tumpalRes.svgMarkup).toContain('fill="#D99B1E"');
    expect(tumpalRes.svgMarkup).toContain('stroke="#18181B"');
  });

  it("memvalidasi rotasi 0° pada seluruh motif STRICT hasil Auto-Generate dan menandai pelanggaran jika dimiringkan", () => {
    const generated = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "L",
      baseColor: blackBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: [
        "batang_garing",
        "pucuk_rabung",
        "anggrek_tewu",
        "bajakah_kalalawit",
      ],
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
      enableTumpalBorder: true,
    });

    const all = [...generated.frontItems, ...generated.backItems];
    const validReport = validateStrictMotifZeroRotation(all, motifsCatalog.motifs);
    expect(validReport.allPassed).toBe(true);
    expect(validReport.checkedStrictCount).toBeGreaterThan(0);

    const broken = all.map((it, idx) =>
      idx === 0 ? { ...it, angleDeg: 8 } : it
    );
    const invalidReport = validateStrictMotifZeroRotation(broken, motifsCatalog.motifs);
    expect(invalidReport.allPassed).toBe(false);
    expect(invalidReport.violations).toHaveLength(1);
  });

  it("tetap menjaga rentang diameter & opacity titik bintik serta toggle nonaktif", () => {
    const disabled = buildFillUnderlayForSide({
      template: longShirt,
      side: "tampak_depan",
      baseColorHex: "#1B1B1E",
      fillLayersConfig: DISABLED_FILL_CONFIG,
    });
    expect(disabled).toBeNull();

    const tex = generateBintikTextureLayer({
      widthPx: longShirt.calibrasi_kanvas.widthPx,
      heightPx: longShirt.calibrasi_kanvas.heightPx,
      pxPerCm: longShirt.calibrasi_kanvas.pxPerCm,
      baseColorHex: "#1B1B1E",
      clipPathId: longShirt.tampilan.tampak_depan.clip_region_id,
      placementZones: longShirt.tampilan.tampak_depan.placementZones,
      seed: 202505,
    });

    expect(tex.minDiameterCm).toBe(0.15);
    expect(tex.maxDiameterCm).toBe(0.4);
    const opacityMatches = Array.from(
      tex.svgMarkup.matchAll(/fill-opacity="([^"]+)"/g)
    ).map((m) => parseFloat(m[1]));
    for (const op of opacityMatches) {
      expect(op).toBeGreaterThanOrEqual(0.12);
      expect(op).toBeLessThanOrEqual(0.25);
    }
  });

  it("mendukung seluruh 6 templat variasi motif latar bintik bebas hak cipta dengan hasil unik & deterministik", () => {
    expect(BINTIK_PATTERN_PRESETS).toHaveLength(6);
    const seenMarkups = new Set<string>();

    for (const preset of BINTIK_PATTERN_PRESETS) {
      const a = generateBintikTextureLayer({
        widthPx: longShirt.calibrasi_kanvas.widthPx,
        heightPx: longShirt.calibrasi_kanvas.heightPx,
        pxPerCm: longShirt.calibrasi_kanvas.pxPerCm,
        baseColorHex: "#1B1B1E",
        clipPathId: longShirt.tampilan.tampak_depan.clip_region_id,
        placementZones: longShirt.tampilan.tampak_depan.placementZones,
        seed: 202505,
        patternStyle: preset.id,
      });
      const b = generateBintikTextureLayer({
        widthPx: longShirt.calibrasi_kanvas.widthPx,
        heightPx: longShirt.calibrasi_kanvas.heightPx,
        pxPerCm: longShirt.calibrasi_kanvas.pxPerCm,
        baseColorHex: "#1B1B1E",
        clipPathId: longShirt.tampilan.tampak_depan.clip_region_id,
        placementZones: longShirt.tampilan.tampak_depan.placementZones,
        seed: 202505,
        patternStyle: preset.id,
      });

      expect(a.dotCount, preset.id).toBeGreaterThan(80);
      expect(a.svgMarkup).toBe(b.svgMarkup);
      expect(a.svgMarkup).toContain(`data-bintik-pattern="${preset.id}"`);
      seenMarkups.add(a.svgMarkup);

      for (const c of a.colorsUsed) {
        expect(ALLOWED_FILL_PALETTE.has(c.toUpperCase())).toBe(true);
      }

      const opacities = Array.from(
        a.svgMarkup.matchAll(/(?:fill-opacity|stroke-opacity|opacity)="([^"]+)"/g)
      ).map((m) => parseFloat(m[1]));
      expect(opacities.length).toBeGreaterThan(0);
      for (const op of opacities) {
        expect(op).toBeGreaterThanOrEqual(0.12);
        expect(op).toBeLessThanOrEqual(0.25);
      }
    }

    expect(seenMarkups.size).toBe(6);
  });
});
