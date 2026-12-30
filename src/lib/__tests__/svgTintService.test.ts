// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  isColorDark,
  recolorMotifSvg,
  splitAndRecolorTemplateSvg,
  svgToDataUrl,
} from "@/lib/svgTintService";

const SAMPLE_MOTIF_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 320">
  <path d="M 10 10 L 50 50" fill="#D99B1E" stroke="#18181B" stroke-width="2" data-color-role="primary"/>
  <path d="M 20 20 L 60 60" fill="none" stroke="#18181B" stroke-width="3" data-color-role="outline"/>
  <circle cx="40" cy="40" r="3" fill="#F8F6F0" data-color-role="detail"/>
</svg>`;

const SAMPLE_TEMPLATE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 740">
  <defs>
    <clipPath id="clip-garment-body">
      <path d="M 100 100 L 800 100 L 800 600 L 100 600 Z"/>
    </clipPath>
  </defs>
  <g id="fabric-base" data-color-role="fabric-base">
    <path d="M 100 100 L 800 100 L 800 600 L 100 600 Z" fill="#F5F2EB" stroke="#27272A" data-color-role="fabric-base"/>
  </g>
  <g id="garment-details">
    <line x1="450" y1="100" x2="450" y2="600" stroke="#27272A"/>
  </g>
</svg>`;

describe("svgTintService", () => {
  it("mengubah warna elemen SVG motif berdasarkan data-color-role dan menetapkan ukuran viewBox", () => {
    const out = recolorMotifSvg(SAMPLE_MOTIF_SVG, {
      primary: "#B91C1C",
      secondary: "#15803D",
      accent: "#EAB308",
      outline: "#1E3A5F",
      detail: "#FFFFFF",
    });

    expect(out).toContain('width="220"');
    expect(out).toContain('height="320"');
    expect(out).toContain('fill="#B91C1C"');
    expect(out).toContain('stroke="#1E3A5F"');
    expect(out).toContain('fill="#FFFFFF"');
  });

  it("memisahkan lapisan alas kain, detail jahitan, serta clipPathD dan menyesuaikan kontras kain gelap", () => {
    const res = splitAndRecolorTemplateSvg(SAMPLE_TEMPLATE_SVG, "#18181B");

    expect(res.clipPathD).toBe("M 100 100 L 800 100 L 800 600 L 100 600 Z");
    expect(res.fabricBaseSvgString).toContain('fill="#18181B"');
    expect(res.fabricBaseSvgString).toContain('stroke="#D4D4D8"');
    expect(res.fabricBaseSvgString).not.toContain('id="garment-details"');

    expect(res.detailsSvgString).toContain('id="garment-details"');
    expect(res.detailsSvgString).toContain('stroke="#E4E4E7"');
    expect(res.detailsSvgString).not.toContain('id="fabric-base"');
  });

  it("menyisipkan lapisan latar bintik hanya ke fabricBaseSvgString di bawah garment-details", () => {
    const extraLayer =
      '<g id="bintik-texture-layer" clip-path="url(#clip-garment-body)"><circle cx="200" cy="200" r="1.4" fill="#D99B1E" fill-opacity="0.2"/></g>';
    const res = splitAndRecolorTemplateSvg(SAMPLE_TEMPLATE_SVG, "#1B1B1E", extraLayer);

    expect(res.fabricBaseSvgString).toContain('id="bintik-texture-layer"');
    expect(res.fabricBaseSvgString).not.toContain('id="garment-details"');
    expect(res.detailsSvgString).toContain('id="garment-details"');
    expect(res.detailsSvgString).not.toContain('id="bintik-texture-layer"');
  });

  it("mendeteksi warna terang vs gelap secara akurat dan membuat Data URL valid", () => {
    expect(isColorDark("#F5F2EB")).toBe(false);
    expect(isColorDark("#18181B")).toBe(true);
    expect(isColorDark("#1E3A5F")).toBe(true);
    expect(svgToDataUrl("<svg/>").startsWith("data:image/svg+xml;charset=utf-8,")).toBe(
      true
    );
  });
});

it("mempertahankan urutan lapisan batik, clip path dan detail tanpa menggandakan isian", () => {
  const pattern = '<g id="titik" clip-path="url(#clip-garment-body)"><circle r="1"/></g><g id="tepi"/>';
  const output = splitAndRecolorTemplateSvg(SAMPLE_TEMPLATE_SVG, "#F5F2EB", pattern);
  const parse = (text: string) => new DOMParser().parseFromString(text, "image/svg+xml");
  for (const svg of [output.svgString, output.fabricBaseSvgString]) {
    const doc = parse(svg);
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.querySelectorAll("#titik")).toHaveLength(1);
    expect(doc.querySelector("#titik + #tepi")).not.toBeNull();
    expect(doc.querySelector("#clip-garment-body")).not.toBeNull();
  }
  expect(output.svgString.indexOf('id="tepi"')).toBeLessThan(output.svgString.indexOf('id="garment-details"'));
  expect(output.detailsSvgString).not.toContain('id="titik"');
  expect(output.fabricBaseSvgString).not.toContain('id="garment-details"');
});
