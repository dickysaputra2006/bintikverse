import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import {
  clampRotationForMotif,
  detectOccupiedZones,
  evaluateCosmologyHierarchy,
  normalizeAngleDeg,
  validateAutoGenerateSelection,
  validateMotifPlacement,
  validateMotifSelectionCompatibility,
} from "@/lib/pakemEngine";
import { computeObjectDimensionsCm, hexToRgbAndCmyk, pxToCm } from "@/lib/unitConverter";
import type { AturanPakemData, MotifCatalogData, PolaPakaianData } from "@/types/bintik";

const DATA_DIR = path.resolve(process.cwd(), "data");
const motifsCatalog = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "filosofi_motif.json"), "utf-8")
) as MotifCatalogData;
const aturanPakem = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "aturan_pakem.json"), "utf-8")
) as AturanPakemData;
const polaPakaian = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "pola_pakaian.json"), "utf-8")
) as PolaPakaianData;

function getMotif(id: string) {
  const m = motifsCatalog.motifs.find((item) => item.id === id);
  if (!m) throw new Error(`Motif ${id} not found`);
  return m;
}

describe("pakemEngine — Aturan Budaya & Cultural Constraints", () => {
  const longShirt = polaPakaian.templates.find((t) => t.id === "kemeja_lengan_panjang")!;
  const frontZones = longShirt.tampilan.tampak_depan.placementZones;
  const clothSheet = polaPakaian.templates.find((t) => t.id === "lembaran_kain_utuh")!;
  const clothFrontZones = clothSheet.tampilan.tampak_depan.placementZones;

  it("menormalkan sudut Fabric.js (0..360) menjadi (-180..180]", () => {
    expect(normalizeAngleDeg(355)).toBe(-5);
    expect(normalizeAngleDeg(180)).toBe(180);
    expect(normalizeAngleDeg(185)).toBe(-175);
    expect(normalizeAngleDeg(-180)).toBe(180);
  });

  it("mengunci rotasi Batang Garing agar tidak terbalik dan tetap di [-10, 10]", () => {
    const batang = getMotif("batang_garing");
    expect(clampRotationForMotif(354, batang)).toEqual({
      angleDeg: -6,
      wasClamped: false,
      warningMessage: null,
    });
    const upsideDown = clampRotationForMotif(180, batang);
    expect(upsideDown.wasClamped).toBe(true);
    expect(upsideDown.angleDeg).toBe(10);
    expect(upsideDown.warningMessage).toContain("Batang Garing");

    const tiltedLeft = clampRotationForMotif(320, batang); // -40 deg
    expect(tiltedLeft.wasClamped).toBe(true);
    expect(tiltedLeft.angleDeg).toBe(-10);
  });

  it("mengizinkan Anggrek Tewu miring hingga +/- 35° namun memberi saran jika melebihi batas", () => {
    const anggrek = getMotif("anggrek_tewu");
    expect(clampRotationForMotif(35, anggrek).wasClamped).toBe(false);
    const val = validateMotifPlacement(
      anggrek,
      55,
      false,
      { left: 320, top: 200, width: 80, height: 80 },
      frontZones,
      aturanPakem.zona_penempatan
    );
    expect(val.isValid).toBe(true);
    expect(val.severity).toBe("advisory");
  });

  it("menolak Batang Garing di zona ujung_bawah, ujung_lengan, dan tepi_bawah_kain", () => {
    const batang = getMotif("batang_garing");

    const hemDrop = validateMotifPlacement(
      batang,
      0,
      false,
      { left: 380, top: 552, width: 80, height: 60 }, // center y=582 inside ujung_bawah
      frontZones,
      aturanPakem.zona_penempatan
    );
    expect(hemDrop.isValid).toBe(false);
    expect(hemDrop.violationTypes).toContain("zona");

    const cuffDrop = validateMotifPlacement(
      batang,
      0,
      false,
      { left: 84, top: 455, width: 65, height: 70 }, // inside right sleeve cuff (viewer left)
      frontZones,
      aturanPakem.zona_penempatan
    );
    expect(cuffDrop.isValid).toBe(false);
    expect(cuffDrop.violationTypes).toContain("zona");

    const clothBottomHem = validateMotifPlacement(
      batang,
      0,
      false,
      { left: 480, top: 450, width: 90, height: 42 },
      clothFrontZones,
      aturanPakem.zona_penempatan
    );
    expect(clothBottomHem.isValid).toBe(false);
    expect(clothBottomHem.violationTypes).toContain("zona");
  });

  it("mengizinkan Batang Garing tegak di dada_tengah & menolak flipY vertikal", () => {
    const batang = getMotif("batang_garing");
    const chestCenter = validateMotifPlacement(
      batang,
      0,
      false,
      { left: 390, top: 185, width: 120, height: 150 },
      frontZones,
      aturanPakem.zona_penempatan
    );
    expect(chestCenter.isValid).toBe(true);
    expect(chestCenter.severity).toBe("ok");
    expect(chestCenter.primaryZone?.id).toBe("dada_tengah");

    const flippedVert = validateMotifPlacement(
      batang,
      0,
      true,
      { left: 390, top: 185, width: 120, height: 150 },
      frontZones,
      aturanPakem.zona_penempatan
    );
    expect(flippedVert.isValid).toBe(false);
    expect(flippedVert.violationTypes).toContain("flipVertical");
  });

  it("mengizinkan Bajakah Kalalawit dan Kelakai bebas rotasi & bebas zona termasuk ujung_bawah", () => {
    const bajakah = getMotif("bajakah_kalalawit");
    const res = validateMotifPlacement(
      bajakah,
      145,
      true,
      { left: 360, top: 558, width: 90, height: 44 },
      frontZones,
      aturanPakem.zona_penempatan
    );
    expect(res.isValid).toBe(true);
    expect(res.severity).toBe("ok");
  });

  it("memilih dada_kiri sebagai zona utama saat motif saku ditempatkan di dada kiri", () => {
    const { primaryZone } = detectOccupiedZones(
      { left: 505, top: 195, width: 95, height: 95 },
      frontZones
    );
    expect(primaryZone?.id).toBe("dada_kiri");
  });

  it("mengevaluasi poros fokus utama Batang Garing dan keserasian sulur pengikat", () => {
    const aligned = evaluateCosmologyHierarchy(
      [
        { motifId: "batang_garing", centerY: 220 },
        { motifId: "bajakah_kalalawit", centerY: 360 },
      ],
      aturanPakem.aturan_kombinasi_kosmologi
    );
    expect(aligned.some((r) => r.ruleId === "poros_batang_garing_ngaju" && r.status === "aligned")).toBe(true);

    const missingPrimary = evaluateCosmologyHierarchy(
      [
        { motifId: "bajakah_kalalawit", centerY: 220 },
        { motifId: "kelakai", centerY: 360 },
      ],
      aturanPakem.aturan_kombinasi_kosmologi
    );
    expect(missingPrimary.some((r) => r.ruleId === "poros_batang_garing_ngaju" && r.status === "tip")).toBe(true);
  });
});

describe("unitConverter — Kalibrasi pxPerCm & Konversi CMYK", () => {
  it("mengonversi piksel ke sentimeter secara presisi untuk busana (7.0) dan kain utuh (4.0)", () => {
    expect(pxToCm(70, 7.0)).toBe(10);
    expect(pxToCm(1000, 4.0)).toBe(250);
    expect(pxToCm(460, 4.0)).toBe(115);

    const dims = computeObjectDimensionsCm(
      { left: 280, top: 140, width: 140, height: 210 },
      7.0
    );
    expect(dims).toEqual({
      widthCm: 20,
      heightCm: 30,
      centerXCm: 50,
      centerYCm: 35,
    });
  });

  it("mengonversi warna HEX ke RGB dan CMYK", () => {
    expect(hexToRgbAndCmyk("#D99B1E").rgb).toBe("217, 155, 30");
    expect(hexToRgbAndCmyk("#18181B").rgb).toBe("24, 24, 27");
  });
});

describe("pakemEngine — Fokus Katalog 8 Motif & Validasi Aturan Pakem", () => {
  it("memastikan katalog terfokus pada 8 motif (1 Pakem Utama Batang Garing + 7 pendukung/fleksibel)", () => {
    expect(motifsCatalog.motifs).toHaveLength(8);
    const strictMotifs = motifsCatalog.motifs.filter(
      (m) => m.constraints.enforcementLevel === "strict"
    );
    expect(strictMotifs.map((m) => m.id)).toEqual(["batang_garing"]);
  });

  it("mengizinkan Batang Garing digandakan bersama 7 motif pendukung dan fleksibel di katalog", () => {
    const activeSet = ["batang_garing"];

    const duplicateBatang = validateMotifSelectionCompatibility(
      "batang_garing",
      activeSet,
      motifsCatalog.motifs,
      aturanPakem
    );
    expect(duplicateBatang.allowed).toBe(true);

    for (const supportId of [
      "pucuk_rabung",
      "anggrek_tewu",
      "rampang_garantung",
      "bajakah_kalalawit",
      "kelakai",
      "kambang_munduk",
      "gumin_tambun",
    ]) {
      const res = validateMotifSelectionCompatibility(
        supportId,
        activeSet,
        motifsCatalog.motifs,
        aturanPakem
      );
      expect(res.allowed, supportId).toBe(true);
    }
  });

  it("tetap mendukung penegakan larangan konflik & batas kuota strict melalui fixture aturan pakem", () => {
    const batang = getMotif("batang_garing");
    const bajakah = getMotif("bajakah_kalalawit");
    const altStrictA = { ...batang, id: "strict_a", nama: "Pakem Uji A" };
    const altStrictB = { ...batang, id: "strict_b", nama: "Pakem Uji B" };
    const mockRuleData: AturanPakemData = {
      ...aturanPakem,
      batas_kuota_pakem: {
        ...aturanPakem.batas_kuota_pakem,
        max_distinct_strict_manual: 1,
      },
      aturan_larangan_gabung_pakem: [
        {
          id: "uji_konflik_adat",
          nama: "Uji Konflik Lintas Tradisi",
          kelompok_a: ["strict_a"],
          kelompok_b: ["strict_b"],
          referensi: "Aturan Uji",
          alasan_ui: "Konteks adat berbeda.",
        },
      ],
    };

    const conflictRes = validateMotifSelectionCompatibility(
      "strict_b",
      ["strict_a"],
      [altStrictA, altStrictB, bajakah],
      mockRuleData
    );
    expect(conflictRes.allowed).toBe(false);
    expect(conflictRes.reasonType).toBe("incompatibility");

    const quotaRes = validateMotifSelectionCompatibility(
      "strict_a",
      ["batang_garing"],
      [batang, altStrictA, bajakah],
      mockRuleData
    );
    expect(quotaRes.allowed).toBe(false);
    expect(quotaRes.reasonType).toBe("strict_quota");
  });

  it("memvalidasi kuota min–max fokus Batang Garing sebelum Auto-Generate", () => {
    const noStrict = validateAutoGenerateSelection(
      ["pucuk_rabung", "bajakah_kalalawit"],
      motifsCatalog.motifs,
      aturanPakem
    );
    expect(noStrict.isValid).toBe(false);

    const noFiller = validateAutoGenerateSelection(
      ["batang_garing", "pucuk_rabung"],
      motifsCatalog.motifs,
      aturanPakem
    );
    expect(noFiller.isValid).toBe(false);

    const valid = validateAutoGenerateSelection(
      ["batang_garing", "pucuk_rabung", "anggrek_tewu", "bajakah_kalalawit"],
      motifsCatalog.motifs,
      aturanPakem
    );
    expect(valid.isValid).toBe(true);
    expect(valid.strictCount).toBe(1);
    expect(valid.advisoryCount).toBe(2);
    expect(valid.freeCount).toBe(1);
  });
});
