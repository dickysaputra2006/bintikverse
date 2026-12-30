import { describe, expect, it } from "vitest";
import type { BatikFillLayersConfig, CanvasObjectItem, GarmentTemplate } from "@/types/bintik";
import { garmentLayersKey, resolveItemTransform } from "@/lib/garmentLayers";

const item = {
  motifId: "batang_garing",
  leftPx: 100,
  topPx: 200,
  widthPx: 60,
  heightPx: 80,
  angleDeg: 0,
} as CanvasObjectItem;

const fill: BatikFillLayersConfig = {
  enableBintikTexture: true,
  bintikPattern: "cecek_half_drop",
  enableIsenIsen: true,
  enableCrossDiamond: true,
  enableTumpalBorder: true,
  seed: 1,
};

const params = {
  template: { id: "kemeja" } as GarmentTemplate,
  side: "tampak_depan" as const,
  baseColorHex: "#6B141A",
  fill,
  items: [item],
  motifs: [],
  scale: 1.5,
};

describe("garmentLayersKey", () => {
  it("berubah saat motif berpindah karena isen-isen harus menghindarinya", () => {
    const moved = { ...params, items: [{ ...item, leftPx: 140 }] };
    expect(garmentLayersKey(moved)).not.toBe(garmentLayersKey(params));
  });

  it("tidak berubah saat hanya warna atau urutan motif yang diganti", () => {
    const other = { ...item, motifId: "kelakai", leftPx: 300 };
    const recolored = { ...item, roleColors: { primary: "#000000" } } as CanvasObjectItem;
    expect(garmentLayersKey({ ...params, items: [recolored] })).toBe(garmentLayersKey(params));
    expect(garmentLayersKey({ ...params, items: [item, other] })).toBe(
      garmentLayersKey({ ...params, items: [other, item] })
    );
  });

  it("tidak bergantung pada motif bila isen-isen dan silang dimatikan", () => {
    const quiet = { ...fill, enableIsenIsen: false, enableCrossDiamond: false };
    expect(garmentLayersKey({ ...params, fill: quiet, items: [] })).toBe(
      garmentLayersKey({ ...params, fill: quiet })
    );
  });
});

describe("resolveItemTransform", () => {
  it("memakai skala tersimpan bila ada", () => {
    const t = resolveItemTransform(
      { ...item, scaleX: 0.5, scaleY: 0.4, centerXPx: 10, centerYPx: 20 },
      { width: 200, height: 300 }
    );
    expect(t).toEqual({ centerX: 10, centerY: 20, scaleX: 0.5, scaleY: 0.4 });
  });

  it("menghitung skala dari lebar kotak, termasuk saat diputar", () => {
    const size = { width: 200, height: 100 };
    expect(resolveItemTransform(item, size)).toMatchObject({ centerX: 130, centerY: 240, scaleX: 0.3 });
    expect(resolveItemTransform({ ...item, angleDeg: 90 }, size).scaleX).toBeCloseTo(0.6);
  });
});
