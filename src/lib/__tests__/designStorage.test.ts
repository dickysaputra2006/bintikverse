import { describe, expect, it } from "vitest";
import type { BintikDataset } from "@/types/bintik";
import { parseSavedDesign } from "@/lib/designStorage";
import { parseOrder } from "@/lib/usePayment";
import aturanPakem from "../../../data/aturan_pakem.json";
import colorPalettes from "../../../data/color_palettes.json";
import motifsData from "../../../data/filosofi_motif.json";
import polaPakaian from "../../../data/pola_pakaian.json";

const dataset = { aturanPakem, colorPalettes, motifsData, polaPakaian } as unknown as BintikDataset;
const template = dataset.polaPakaian.templates[0];
const motif = dataset.motifsData.motifs[0];

const saved = (overrides: object = {}) => ({
  present: {
    templateId: template.id,
    selectedSize: template.sizeCharts[0].size,
    frontItems: [
      {
        instanceId: "a",
        motifId: motif.id,
        motifName: motif.nama,
        viewSide: "tampak_depan",
        leftPx: 1,
        topPx: 1,
        widthPx: 50,
        heightPx: 50,
        angleDeg: 0,
        flipX: false,
        flipY: false,
        roleColors: motif.default_colors,
        detectedZones: [],
        primaryZoneLabel: "",
        validationStatus: "ok",
        validationMessages: [],
        ...overrides,
      },
    ],
    backItems: [],
  },
  fabricId: dataset.polaPakaian.pilihan_bahan_kain[0].id,
  baseColorId: dataset.colorPalettes.kain_dasar_benang_bintik[0].id,
  fill: { bintikPattern: "cecek_half_drop", seed: 1 },
});

describe("parseSavedDesign", () => {
  it("memulihkan desain yang utuh", () => {
    expect(parseSavedDesign(JSON.stringify(saved()), dataset)?.present.frontItems).toHaveLength(1);
  });

  it.each([
    ["motif yang sudah tidak ada", { motifId: "hilang" }],
    ["sisi yang tertukar", { viewSide: "tampak_belakang" }],
    ["angka rusak", { leftPx: null }],
  ])("menolak %s", (_label, overrides) => {
    expect(parseSavedDesign(JSON.stringify(saved(overrides)), dataset)).toBeNull();
  });

  it("menolak data kosong atau bukan JSON", () => {
    expect(parseSavedDesign(null, dataset)).toBeNull();
    expect(parseSavedDesign("{", dataset)).toBeNull();
    expect(parseSavedDesign("{}", dataset)).toBeNull();
  });
});

describe("parseOrder", () => {
  it("menerima transaksi lama tanpa createdAt dan menolak data rusak", () => {
    const order = { orderId: "BV-1", amount: 25000, qrUrl: "https://contoh.id/qr" };
    expect(parseOrder(JSON.stringify(order))).toEqual(order);
    expect(parseOrder(JSON.stringify({ ...order, qrUrl: "javascript:alert(1)" }))).toBeNull();
    expect(parseOrder(JSON.stringify({ orderId: "BV-1" }))).toBeNull();
    expect(parseOrder("rusak")).toBeNull();
    expect(parseOrder(null)).toBeNull();
  });
});
