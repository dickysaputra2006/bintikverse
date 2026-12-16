import type { ColorRole, ColorRoleMap } from "@/types/bintik";

const ROLES: ColorRole[] = ["primary", "secondary", "accent", "outline", "detail"];

/**
 * Mengubah warna tiap lapisan vektor motif SVG berdasarkan atribut `data-color-role`
 * sehingga motif tetap tajam secara vektor dan selaras dengan palet Lime Ba.
 */
export function recolorMotifSvg(rawSvg: string, roleColors: ColorRoleMap): string {
  if (typeof DOMParser === "undefined" || typeof XMLSerializer === "undefined") {
    return rawSvg;
  }

  const doc = new DOMParser().parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  const viewBox = svg.getAttribute("viewBox");
  if (viewBox) {
    const parts = viewBox.trim().split(/\s+/);
    if (parts.length === 4) {
      svg.setAttribute("width", parts[2]);
      svg.setAttribute("height", parts[3]);
    }
  }

  const elements = svg.querySelectorAll("[data-color-role]");
  elements.forEach((el) => {
    const role = el.getAttribute("data-color-role") as ColorRole | null;
    if (!role || !ROLES.includes(role)) return;
    const targetHex = roleColors[role];
    if (!targetHex) return;

    const currentFill = el.getAttribute("fill");
    const currentStroke = el.getAttribute("stroke");

    if (currentFill && currentFill !== "none") {
      el.setAttribute("fill", targetHex);
    }
    if (currentStroke && currentStroke !== "none") {
      // Khusus peran outline tetap memakai warna garis luar apabila elemen juga memiliki fill peran berbeda
      if (role === "outline" || currentFill === "none" || !currentFill) {
        el.setAttribute("stroke", targetHex);
      }
    }
  });

  return new XMLSerializer().serializeToString(svg);
}

export interface TemplateLayerSvgs {
  svgString: string;
  fabricBaseSvgString: string;
  detailsSvgString: string;
  clipPathSvgString: string | null;
  clipPathD: string | null;
}

/**
 * Mengubah warna dasar kain templat pakaian/lembaran sekaligus memisahkan lapisan alas kain
 * (`#fabric-base` beserta lapisan isian bawah opsional seperti `#bintik-texture-layer`),
 * lapisan detail jahitan/kerah/kancing (`#garment-details`), serta path pemotong.
 */
export function splitAndRecolorTemplateSvg(
  rawSvg: string,
  fabricHex: string,
  extraBaseLayerSvg?: string | null
): TemplateLayerSvgs {
  if (typeof DOMParser === "undefined" || typeof XMLSerializer === "undefined") {
    return {
      svgString: rawSvg,
      fabricBaseSvgString: rawSvg,
      detailsSvgString: rawSvg,
      clipPathSvgString: null,
      clipPathD: null,
    };
  }

  const doc = new DOMParser().parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  const viewBox = svg.getAttribute("viewBox") || "0 0 900 740";
  const [, , vbW, vbH] = viewBox.trim().split(/\s+/);
  if (vbW && vbH) {
    svg.setAttribute("width", vbW);
    svg.setAttribute("height", vbH);
  }

  const isDarkFabric = isColorDark(fabricHex);

  const fabricNodes = svg.querySelectorAll('[data-color-role="fabric-base"]');
  fabricNodes.forEach((node) => {
    const fill = node.getAttribute("fill");
    if (fill && fill !== "none") {
      node.setAttribute("fill", fabricHex);
    }
    if (isDarkFabric) {
      const stroke = node.getAttribute("stroke");
      if (stroke === "#27272A") {
        node.setAttribute("stroke", "#D4D4D8");
      }
    }
  });

  if (isDarkFabric) {
    const detailGroup = svg.querySelector("#garment-details");
    if (detailGroup) {
      detailGroup.querySelectorAll("[stroke]").forEach((el) => {
        const s = el.getAttribute("stroke");
        if (s === "#27272A") el.setAttribute("stroke", "#E4E4E7");
        if (s === "#71717A") el.setAttribute("stroke", "#A1A1AA");
      });
    }
  }

  if (extraBaseLayerSvg && extraBaseLayerSvg.trim().length > 0) {
    const fragmentDoc = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg">${extraBaseLayerSvg}</svg>`,
      "image/svg+xml"
    );
    const fabricGroup = svg.querySelector("#fabric-base");
    const detailGroup = svg.querySelector("#garment-details");
    Array.from(fragmentDoc.documentElement.children).forEach((child) => {
      const imported = doc.importNode(child, true);
      imported.setAttribute("data-fill-underlay", "true");
      if (detailGroup && detailGroup.parentNode === svg) {
        svg.insertBefore(imported, detailGroup);
      } else if (fabricGroup && fabricGroup.parentNode === svg) {
        fabricGroup.after(imported);
      } else {
        svg.appendChild(imported);
      }
    });
  }

  let clipPathSvgString: string | null = null;
  let clipPathD: string | null = null;
  const clipEl = svg.querySelector("clipPath");
  if (clipEl) {
    const shape = clipEl.firstElementChild;
    if (shape) {
      clipPathD = shape.getAttribute("d");
      const cloned = shape.cloneNode(true) as Element;
      cloned.setAttribute("fill", "#000000");
      cloned.removeAttribute("stroke");
      clipPathSvgString = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${vbW}" height="${vbH}">${new XMLSerializer().serializeToString(cloned)}</svg>`;
    }
  }

  const serializer = new XMLSerializer();
  const fullSvg = serializer.serializeToString(svg);

  // Salin hanya alas kain (+ lapisan bintik/pola pengisi bawah) untuk layer background di bawah motif
  const baseDoc = svg.cloneNode(true) as Element;
  const detailsInBase = baseDoc.querySelector("#garment-details");
  detailsInBase?.remove();
  const fabricBaseSvgString = serializer.serializeToString(baseDoc);

  // Salin hanya garis kerah, placket, saku & kancing agar tetap tajam di atas motif
  const detailsDoc = svg.cloneNode(true) as Element;
  detailsDoc
    .querySelectorAll('#fabric-base, #bintik-texture-layer, [data-fill-underlay="true"]')
    .forEach((node) => node.remove());
  const detailsSvgString = serializer.serializeToString(detailsDoc);

  return {
    svgString: fullSvg,
    fabricBaseSvgString,
    detailsSvgString,
    clipPathSvgString,
    clipPathD,
  };
}

/**
 * Mengubah warna dasar kain templat pakaian/lembaran pada elemen bertanda `data-color-role="fabric-base"`,
 * sekaligus menyesuaikan kontras garis jahitan saat kain berwarna gelap (hitam/biru tua/marun tua).
 */
export function recolorTemplateSvg(rawSvg: string, fabricHex: string): {
  svgString: string;
  clipPathSvgString: string | null;
} {
  const { svgString, clipPathSvgString } = splitAndRecolorTemplateSvg(rawSvg, fabricHex);
  return { svgString, clipPathSvgString };
}

/**
 * Mengonversi string SVG menjadi Data URL Base64 UTF-8 yang aman dipakai pada <img> atau Canvas Image.
 */
export function svgToDataUrl(svgString: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
}

export function isColorDark(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Luminance relatif (sRGB standar WCAG)
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance < 0.4;
}
