/**
 * Palet resmi BintikVerse — tidak menambah warna di luar 7 warna inti tradisional.
 */
export const OFFICIAL_BATIK_FILL_PALETTE = [
  "#1B1B1E",
  "#D99B1E",
  "#166534",
  "#B91C1C",
  "#18181B",
  "#F8F6F0",
  "#5C3A21",
] as const;

export type OfficialBatikHex = (typeof OFFICIAL_BATIK_FILL_PALETTE)[number];

export interface WeightedColorChoice {
  hex: OfficialBatikHex;
  weight: number;
}

export interface AdaptiveFillPalette {
  clothFamily:
    | "hitam"
    | "marun_merah"
    | "biru"
    | "cokelat"
    | "hijau"
    | "putih"
    | "kuning";
  bintikColors: WeightedColorChoice[];
  isenPalette: {
    primary: OfficialBatikHex;
    secondary: OfficialBatikHex;
    outline: OfficialBatikHex;
    detail: OfficialBatikHex;
    accent: OfficialBatikHex;
  };
  crossColor: OfficialBatikHex;
  crossSecondary: OfficialBatikHex;
  tumpalA: OfficialBatikHex;
  tumpalB: OfficialBatikHex;
  tumpalStroke: OfficialBatikHex;
}

/**
 * Memetakan warna dasar kain ke kombinasi warna bintik multi-aksen, isen-isen Bajakah,
 * silang/belah ketupat, dan tumpal yang kontras serta bebas tabrakan warna dengan kain.
 */
export function resolveFillPaletteForFabric(baseColorHex: string): AdaptiveFillPalette {
  const clean = baseColorHex.replace("#", "").toUpperCase();
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const upperHex = `#${clean}`;

  const sharedTumpal = {
    tumpalA: "#B91C1C" as OfficialBatikHex,
    tumpalB: "#D99B1E" as OfficialBatikHex,
    tumpalStroke: "#18181B" as OfficialBatikHex,
  };

  // 1. Kain Hitam (#1B1B1E / sangat gelap netral)
  if (upperHex === "#1B1B1E" || upperHex === "#18181B" || (r < 42 && g < 42 && b < 45)) {
    return {
      clothFamily: "hitam",
      bintikColors: [
        { hex: "#D99B1E", weight: 0.48 },
        { hex: "#F8F6F0", weight: 0.28 },
        { hex: "#166534", weight: 0.14 },
        { hex: "#B91C1C", weight: 0.1 },
      ],
      isenPalette: {
        primary: "#166534",
        secondary: "#D99B1E",
        outline: "#D99B1E",
        detail: "#F8F6F0",
        accent: "#B91C1C",
      },
      crossColor: "#D99B1E",
      crossSecondary: "#F8F6F0",
      ...sharedTumpal,
    };
  }

  // 2. Kain Putih Tulang / Terang Netral (#F5F2EB / luminance tinggi tanpa dominan kuning)
  if (r > 220 && g > 215 && b > 205) {
    return {
      clothFamily: "putih",
      bintikColors: [
        { hex: "#5C3A21", weight: 0.36 },
        { hex: "#D99B1E", weight: 0.28 },
        { hex: "#18181B", weight: 0.22 },
        { hex: "#166534", weight: 0.14 },
      ],
      isenPalette: {
        primary: "#166534",
        secondary: "#5C3A21",
        outline: "#18181B",
        detail: "#D99B1E",
        accent: "#B91C1C",
      },
      crossColor: "#5C3A21",
      crossSecondary: "#D99B1E",
      ...sharedTumpal,
    };
  }

  // 3. Kain Kuning Bahenda (#D49B1A)
  if (r > 180 && g > 125 && b < 80) {
    return {
      clothFamily: "kuning",
      bintikColors: [
        { hex: "#18181B", weight: 0.34 },
        { hex: "#B91C1C", weight: 0.28 },
        { hex: "#5C3A21", weight: 0.24 },
        { hex: "#166534", weight: 0.14 },
      ],
      isenPalette: {
        primary: "#166534",
        secondary: "#5C3A21",
        outline: "#18181B",
        detail: "#F8F6F0",
        accent: "#B91C1C",
      },
      crossColor: "#18181B",
      crossSecondary: "#5C3A21",
      ...sharedTumpal,
    };
  }

  // 4. Kain Merah Marun / Merah Menyala (#6B141A / #9E1B1E) — hindari merah agar tidak tabrakan
  if (upperHex === "#6B141A" || upperHex === "#9E1B1E" || (r > 95 && r > g * 2.1 && r > b * 2.1)) {
    return {
      clothFamily: "marun_merah",
      bintikColors: [
        { hex: "#D99B1E", weight: 0.52 },
        { hex: "#F8F6F0", weight: 0.34 },
        { hex: "#18181B", weight: 0.14 },
      ],
      isenPalette: {
        primary: "#D99B1E",
        secondary: "#F8F6F0",
        outline: "#18181B",
        detail: "#F8F6F0",
        accent: "#166534",
      },
      crossColor: "#D99B1E",
      crossSecondary: "#F8F6F0",
      ...sharedTumpal,
    };
  }

  // 5. Kain Biru Kahayan (#1E3A5F)
  if (b > r * 1.4 && b >= g) {
    return {
      clothFamily: "biru",
      bintikColors: [
        { hex: "#D99B1E", weight: 0.5 },
        { hex: "#F8F6F0", weight: 0.34 },
        { hex: "#B91C1C", weight: 0.16 },
      ],
      isenPalette: {
        primary: "#D99B1E",
        secondary: "#F8F6F0",
        outline: "#18181B",
        detail: "#F8F6F0",
        accent: "#B91C1C",
      },
      crossColor: "#F8F6F0",
      crossSecondary: "#D99B1E",
      ...sharedTumpal,
    };
  }

  // 6. Kain Hijau Zamrud Borneo (#174E36) — hindari hijau pada bintik/utama isen agar tidak tabrakan
  if (g > r * 1.3 && g >= b) {
    return {
      clothFamily: "hijau",
      bintikColors: [
        { hex: "#D99B1E", weight: 0.5 },
        { hex: "#F8F6F0", weight: 0.34 },
        { hex: "#B91C1C", weight: 0.16 },
      ],
      isenPalette: {
        primary: "#D99B1E",
        secondary: "#F8F6F0",
        outline: "#18181B",
        detail: "#F8F6F0",
        accent: "#B91C1C",
      },
      crossColor: "#D99B1E",
      crossSecondary: "#F8F6F0",
      ...sharedTumpal,
    };
  }

  // 7. Kain Cokelat Tanah / Kayu Ulin (#5C3A21) & warna hangat netral lainnya
  return {
    clothFamily: "cokelat",
    bintikColors: [
      { hex: "#D99B1E", weight: 0.48 },
      { hex: "#F8F6F0", weight: 0.28 },
      { hex: "#18181B", weight: 0.14 },
      { hex: "#B91C1C", weight: 0.1 },
    ],
    isenPalette: {
      primary: "#D99B1E",
      secondary: "#166534",
      outline: "#18181B",
      detail: "#F8F6F0",
      accent: "#B91C1C",
    },
    crossColor: "#D99B1E",
    crossSecondary: "#F8F6F0",
    ...sharedTumpal,
  };
}

/**
 * Memilih warna secara deterministik dari daftar berbobot palet resmi.
 */
export function pickWeightedColor(
  choices: WeightedColorChoice[],
  roll: number
): OfficialBatikHex {
  let acc = 0;
  for (const item of choices) {
    acc += item.weight;
    if (roll <= acc) return item.hex;
  }
  return choices[0].hex;
}
