import { describe, expect, it, vi } from "vitest";
import { jsPDF } from "jspdf";
import { renderFillAndBorderSummarySection } from "@/lib/blueprintPdfSections";
import type { CompositeFillLayersResult, FillZoneSummary } from "@/types/bintik";
import type { StrictRotationValidationReport } from "@/lib/batikCollisionEngine";

function buildFillResult(summaries: FillZoneSummary[]): CompositeFillLayersResult {
  return {
    svgMarkup: "",
    bintikDotCount: 1382,
    isenCounts: {
      total: 166,
      besar: 6,
      sedang: 28,
      kecil: 132,
    },
    crossDiamondCount: 72,
    tumpalTriangleCount: 28,
    zoneSummaries: summaries,
    colorsUsed: ["#D99B1E", "#B91C1C"],
  };
}

const PASSING_REPORT: StrictRotationValidationReport = {
  allPassed: true,
  checkedStrictCount: 3,
  violations: [],
};

function makeSampleSummaries(): { front: FillZoneSummary[]; back: FillZoneSummary[] } {
  const front: FillZoneSummary[] = [
    {
      viewSide: "tampak_depan",
      zoneId: "ujung_bawah",
      zoneLabel: "Kelim / Ujung Bawah Depan",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: 20,
      sizeRangeCm: "2.6 x 3.2 cm",
      gridSpacingCm: "2.6 cm (kontinu)",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "ujung_lengan",
      zoneLabel: "Manset Lengan Kanan & Kiri",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: 8,
      sizeRangeCm: "2.0 x 2.2 cm",
      gridSpacingCm: "2.0 cm (kontinu)",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "plaket_kancing",
      zoneLabel: "Garis Plaket Kancing Tengah",
      layerKind: "silang_ketupat",
      jenisLabel: "Pola Silang & Belah Ketupat Tipis",
      count: 42,
      sizeRangeCm: "0.08 cm (garis)",
      gridSpacingCm: "1.8 cm",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "dada_kanan",
      zoneLabel: "Dada Kanan",
      layerKind: "isen_besar",
      jenisLabel: "Bajakah Kalalawit Besar (Pendukung)",
      count: 6,
      sizeRangeCm: "4.0-5.0 cm",
      gridSpacingCm: "6.0 cm (half-drop)",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "dada_kiri",
      zoneLabel: "Dada Kiri (Area Saku)",
      layerKind: "isen_sedang",
      jenisLabel: "Bajakah Kalalawit Sedang (Isen Utama)",
      count: 18,
      sizeRangeCm: "2.5-3.5 cm",
      gridSpacingCm: "4.0 cm (half-drop)",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "pinggang_tengah",
      zoneLabel: "Pinggang Tengah",
      layerKind: "isen_kecil",
      jenisLabel: "Bajakah Kalalawit Kecil (Isen Halus)",
      count: 64,
      sizeRangeCm: "1.0-1.5 cm",
      gridSpacingCm: "2.3 cm (half-drop)",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "lengan_kanan",
      zoneLabel: "Lengan Kanan (Pemakai)",
      layerKind: "isen_kecil",
      jenisLabel: "Bajakah Kalalawit Kecil (Isen Halus)",
      count: 34,
      sizeRangeCm: "1.0-1.5 cm",
      gridSpacingCm: "2.3 cm (half-drop)",
    },
    {
      viewSide: "tampak_depan",
      zoneId: "badan_depan_bintik",
      zoneLabel: "Seluruh Badan Depan & Lengan",
      layerKind: "bintik",
      jenisLabel: "Tekstur Latar: Cecek Half-Drop Tradisional",
      count: 1382,
      sizeRangeCm: "0.18-0.38 cm",
      gridSpacingCm: "1.5 cm",
    },
  ];

  const back: FillZoneSummary[] = [
    {
      viewSide: "tampak_belakang",
      zoneId: "ujung_bawah",
      zoneLabel: "Kelim / Ujung Bawah Belakang",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: 20,
      sizeRangeCm: "2.6 x 3.2 cm",
      gridSpacingCm: "2.6 cm (kontinu)",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "ujung_lengan",
      zoneLabel: "Manset Lengan Kanan & Kiri",
      layerKind: "tumpal",
      jenisLabel: "Border Tumpal Segitiga (#B91C1C / #D99B1E)",
      count: 8,
      sizeRangeCm: "2.0 x 2.2 cm",
      gridSpacingCm: "2.0 cm (kontinu)",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "punggung_atas",
      zoneLabel: "Garis Yoke Punggung Atas",
      layerKind: "silang_ketupat",
      jenisLabel: "Pola Silang & Belah Ketupat Tipis",
      count: 36,
      sizeRangeCm: "0.08 cm (garis)",
      gridSpacingCm: "1.8 cm",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "punggung_tengah",
      zoneLabel: "Punggung Tengah",
      layerKind: "isen_besar",
      jenisLabel: "Bajakah Kalalawit Besar (Pendukung)",
      count: 7,
      sizeRangeCm: "4.0-5.0 cm",
      gridSpacingCm: "6.0 cm (half-drop)",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "punggung_bawah",
      zoneLabel: "Punggung Bawah",
      layerKind: "isen_sedang",
      jenisLabel: "Bajakah Kalalawit Sedang (Isen Utama)",
      count: 27,
      sizeRangeCm: "2.5-3.5 cm",
      gridSpacingCm: "4.0 cm (half-drop)",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "pinggang_belakang",
      zoneLabel: "Pinggang Belakang",
      layerKind: "isen_kecil",
      jenisLabel: "Bajakah Kalalawit Kecil (Isen Halus)",
      count: 58,
      sizeRangeCm: "1.0-1.5 cm",
      gridSpacingCm: "2.3 cm (half-drop)",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "lengan_kiri",
      zoneLabel: "Lengan Kiri (Pemakai)",
      layerKind: "isen_kecil",
      jenisLabel: "Bajakah Kalalawit Kecil (Isen Halus)",
      count: 32,
      sizeRangeCm: "1.0-1.5 cm",
      gridSpacingCm: "2.3 cm (half-drop)",
    },
    {
      viewSide: "tampak_belakang",
      zoneId: "badan_belakang_bintik",
      zoneLabel: "Seluruh Punggung Belakang & Lengan",
      layerKind: "bintik",
      jenisLabel: "Tekstur Latar: Cecek Half-Drop Tradisional",
      count: 1382,
      sizeRangeCm: "0.18-0.38 cm",
      gridSpacingCm: "1.5 cm",
    },
  ];

  return { front, back };
}

describe("renderFillAndBorderSummarySection", () => {
  it("breaks pages cleanly without clipping rows past bottom margin or duplicating headers per page", () => {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const bottomLimit = pdf.internal.pageSize.getHeight() - 16;

    const drawnRects: Array<{ page: number; y: number; h: number }> = [];
    const headerPages: number[] = [];

    const origRect = pdf.rect.bind(pdf);
    vi.spyOn(pdf, "rect").mockImplementation((x, y, w, h, style) => {
      drawnRects.push({ page: pdf.getCurrentPageInfo().pageNumber, y, h });
      return origRect(x, y, w, h, style);
    });

    const origText = pdf.text.bind(pdf);
    vi.spyOn(pdf, "text").mockImplementation((text, x, y, options, transform) => {
      const flat = Array.isArray(text) ? text.join(" ") : String(text);
      if (flat === "Zona Pola") {
        headerPages.push(pdf.getCurrentPageInfo().pageNumber);
      }
      return origText(text, x, y, options, transform);
    });

    const { front, back } = makeSampleSummaries();
    const endY = renderFillAndBorderSummarySection(pdf, {
      margin: 14,
      contentWidth: pdf.internal.pageSize.getWidth() - 28,
      startY: 240,
      fillFront: buildFillResult(front),
      fillBack: buildFillResult(back),
      seed: 202505,
      strictRotationReport: PASSING_REPORT,
    });

    expect(pdf.getNumberOfPages()).toBeGreaterThanOrEqual(2);
    expect(endY).toBeGreaterThanOrEqual(16);
    expect(endY).toBeLessThanOrEqual(bottomLimit);

    // Every drawn rectangle must stay inside the bottom margin
    for (const r of drawnRects) {
      expect(r.y + r.h).toBeLessThanOrEqual(bottomLimit + 0.01);
    }

    // Header "Zona Pola" may appear at most once per page
    const headerCountsPerPage = new Map<number, number>();
    for (const p of headerPages) {
      headerCountsPerPage.set(p, (headerCountsPerPage.get(p) ?? 0) + 1);
    }
    for (const count of headerCountsPerPage.values()) {
      expect(count).toBe(1);
    }
  });

  it("wraps long zone and layer labels without truncating text mid-word", () => {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const emittedChunks: string[] = [];

    const origText = pdf.text.bind(pdf);
    vi.spyOn(pdf, "text").mockImplementation((text, x, y, options, transform) => {
      if (Array.isArray(text)) {
        emittedChunks.push(...text.map(String));
      } else {
        emittedChunks.push(String(text));
      }
      return origText(text, x, y, options, transform);
    });

    const { front, back } = makeSampleSummaries();
    renderFillAndBorderSummarySection(pdf, {
      margin: 14,
      contentWidth: pdf.internal.pageSize.getWidth() - 28,
      startY: 30,
      fillFront: buildFillResult(front),
      fillBack: buildFillResult(back),
      seed: 202505,
      strictRotationReport: PASSING_REPORT,
    });

    const fullText = emittedChunks.join(" ");
    expect(fullText).toContain("Kelim / Ujung Bawah Depan");
    expect(fullText).toContain("Kelim / Ujung Bawah Belakang");
    expect(fullText).toContain("Manset Lengan Kanan & Kiri");
    expect(fullText).toContain("#D99B1E");
  });

  it("renders fallback message cleanly when all fill layers are disabled", () => {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const emittedChunks: string[] = [];

    const origText = pdf.text.bind(pdf);
    vi.spyOn(pdf, "text").mockImplementation((text, x, y, options, transform) => {
      if (Array.isArray(text)) {
        emittedChunks.push(...text.map(String));
      } else {
        emittedChunks.push(String(text));
      }
      return origText(text, x, y, options, transform);
    });

    const endY = renderFillAndBorderSummarySection(pdf, {
      margin: 14,
      contentWidth: pdf.internal.pageSize.getWidth() - 28,
      startY: 30,
      fillFront: { ...buildFillResult([]), bintikDotCount: 0, isenCounts: { total: 0, besar: 0, sedang: 0, kecil: 0 }, crossDiamondCount: 0, tumpalTriangleCount: 0 },
      fillBack: { ...buildFillResult([]), bintikDotCount: 0, isenCounts: { total: 0, besar: 0, sedang: 0, kecil: 0 }, crossDiamondCount: 0, tumpalTriangleCount: 0 },
      seed: 202505,
      strictRotationReport: PASSING_REPORT,
    });

    expect(pdf.getNumberOfPages()).toBe(1);
    expect(endY).toBeGreaterThan(30);
    expect(emittedChunks.join(" ")).toContain("Seluruh lapisan pola pengisi & border sedang dinonaktifkan.");
  });
});
