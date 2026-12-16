import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import {
  AUTO_GENERATE_PRESETS,
  generateExpertBatikLayout,
  harmonizeMotifColorsForBase,
  type LayoutDensity,
} from "@/lib/autoLayoutEngine";
import { buildBatikDesignMeaningSummary } from "@/lib/blueprintExporter";
import { evaluateCosmologyHierarchy, validateAutoGenerateSelection } from "@/lib/pakemEngine";
import type {
  AturanPakemData,
  ColorPaletteData,
  MotifCatalogData,
  PolaPakaianData,
} from "@/types/bintik";

const DATA_DIR = path.resolve(process.cwd(), "data");
const motifsCatalog = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "filosofi_motif.json"), "utf-8")
) as MotifCatalogData;
const colorPalettes = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "color_palettes.json"), "utf-8")
) as ColorPaletteData;
const aturanPakem = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "aturan_pakem.json"), "utf-8")
) as AturanPakemData;
const polaPakaian = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "pola_pakaian.json"), "utf-8")
) as PolaPakaianData;

describe("autoLayoutEngine — Auto-Generate Pakar Benang Bintik & Ringkasan Makna", () => {
  const maroonBase = colorPalettes.kain_dasar_benang_bintik.find(
    (c) => c.id === "merah_marun"
  )!;
  const blackBase = colorPalettes.kain_dasar_benang_bintik.find(
    (c) => c.id === "hitam_eboni"
  )!;

  it("seluruh preset pakar bawaan lulus validasi kuota dan kompatibilitas pakem", () => {
    for (const preset of AUTO_GENERATE_PRESETS) {
      const check = validateAutoGenerateSelection(
        preset.motifIds,
        motifsCatalog.motifs,
        aturanPakem
      );
      expect(check.isValid, preset.nama).toBe(true);
    }
  });

  it("menghasilkan tata letak depan-belakang presisi dan 0 pelanggaran pada keempat templat kain/busana", () => {
    const preset = AUTO_GENERATE_PRESETS[0]; // Kosmologi Tiga Dunia Ngaju
    const densities: LayoutDensity[] = ["minimalis", "harmonis", "upacara"];

    for (const template of polaPakaian.templates) {
      for (const density of densities) {
        const res = generateExpertBatikLayout({
          template,
          selectedSize: template.sizeCharts[0].size,
          baseColor: maroonBase,
          limeBaColors: colorPalettes.lime_ba,
          selectedMotifIds: preset.motifIds,
          motifs: motifsCatalog.motifs,
          aturanPakem,
          density,
          harmonizeColors: true,
        });

        expect(res.frontItems.length, `${template.id}-${density}-front`).toBeGreaterThan(0);
        expect(res.backItems.length, `${template.id}-${density}-back`).toBeGreaterThan(0);

        const all = [...res.frontItems, ...res.backItems];
        const violations = all.filter((item) => item.validationStatus === "violation");
        expect(violations, `${template.id}-${density} violations`).toHaveLength(0);

        // Pastikan poros Batang Garing & sulur pengikat pada masing-masing sisi selalu selaras
        for (const sideItems of [res.frontItems, res.backItems]) {
          const hierarchy = evaluateCosmologyHierarchy(
            sideItems.map((it) => ({
              motifId: it.motifId,
              centerY: it.centerYPx ?? it.topPx + it.heightPx / 2,
            })),
            aturanPakem.aturan_kombinasi_kosmologi
          );
          const batangAxis = hierarchy.find(
            (h) => h.ruleId === "poros_batang_garing_ngaju"
          );
          expect(batangAxis?.status).toBe("aligned");
        }
      }
    }
  });

  it("menskalakan dimensi motif secara proporsional sesuai ukuran pakaian S vs XXL", () => {
    const longShirt = polaPakaian.templates.find((t) => t.id === "kemeja_lengan_panjang")!;
    const preset = AUTO_GENERATE_PRESETS[1];

    const smallRes = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "S",
      baseColor: maroonBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: preset.motifIds,
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
    });

    const xxlRes = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "XXL",
      baseColor: maroonBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: preset.motifIds,
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
    });

    expect(xxlRes.frontItems[0].widthPx).toBeGreaterThan(smallRes.frontItems[0].widthPx);
  });

  it("menyelaraskan kontras warna Lime Ba motif terhadap warna kain gelap/marun", () => {
    const batangGaring = motifsCatalog.motifs.find((m) => m.id === "batang_garing")!;
    const redPrimaryVariant = {
      ...batangGaring,
      default_colors: { ...batangGaring.default_colors, primary: "#B91C1C" },
    };
    const adaptedMaroon = harmonizeMotifColorsForBase(
      redPrimaryVariant,
      maroonBase,
      colorPalettes.lime_ba
    );
    expect(adaptedMaroon.primary.toUpperCase()).not.toBe("#B91C1C");

    const adaptedBlack = harmonizeMotifColorsForBase(
      batangGaring,
      blackBase,
      colorPalettes.lime_ba
    );
    expect(adaptedBlack.outline.toUpperCase()).toBe("#D99B1E");
  });

  it("menyusun ringkasan singkat makna desain batik (pakem + warna) untuk ekspor PDF", () => {
    const longShirt = polaPakaian.templates.find((t) => t.id === "kemeja_lengan_panjang")!;
    const res = generateExpertBatikLayout({
      template: longShirt,
      selectedSize: "L",
      baseColor: maroonBase,
      limeBaColors: colorPalettes.lime_ba,
      selectedMotifIds: AUTO_GENERATE_PRESETS[0].motifIds,
      motifs: motifsCatalog.motifs,
      aturanPakem,
      density: "harmonis",
      harmonizeColors: true,
    });

    const summary = buildBatikDesignMeaningSummary({
      motifs: motifsCatalog.motifs,
      items: [...res.frontItems, ...res.backItems],
      baseColor: maroonBase,
      limeBaColors: colorPalettes.lime_ba,
    });

    expect(summary.ringkasanSingkat).toContain("Batang Garing");
    expect(summary.ringkasanSingkat).toContain("Merah Marun Khas Kalteng");
    expect(summary.ringkasanSingkat).toContain("Lime Ba");
    expect(summary.daftarPakem.length).toBeGreaterThanOrEqual(4);
    expect(summary.butirWarna.some((w) => w.label.includes("Kain Dasar"))).toBe(true);
    expect(summary.butirWarna.some((w) => w.label.includes("Bahenda"))).toBe(true);
  });
});
