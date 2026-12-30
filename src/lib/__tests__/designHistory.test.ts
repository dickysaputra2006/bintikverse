import { describe, expect, it } from "vitest";
import type { CanvasObjectItem, ViewSide } from "@/types/bintik";
import {
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  updateSide,
  type StudioSnapshot,
} from "@/lib/designHistory";

const item = (instanceId: string, viewSide: ViewSide = "tampak_depan") =>
  ({ instanceId, viewSide }) as CanvasObjectItem;

const empty: StudioSnapshot = {
  templateId: "kemeja",
  selectedSize: "L",
  frontItems: [],
  backItems: [],
};

describe("designHistory", () => {
  it("undo pertama mengembalikan desain sebelum perubahan, bukan perubahan itu sendiri", () => {
    const generated = { ...empty, frontItems: [item("a"), item("b")] };
    const history = pushHistory(createHistory(empty), generated);
    expect(undoHistory(history).present).toBe(empty);
    expect(redoHistory(undoHistory(history)).present).toBe(generated);
  });

  it("menambah motif saat kanvas masih memuat tidak menghapus motif Auto-Generate", () => {
    const generated = {
      ...empty,
      frontItems: Array.from({ length: 12 }, (_, i) => item(`f${i}`)),
      backItems: Array.from({ length: 8 }, (_, i) => item(`b${i}`, "tampak_belakang")),
    };
    const next = updateSide(generated, "tampak_depan", (items) => [...items, item("baru")]);
    expect(next.frontItems).toHaveLength(13);
    expect(next.backItems).toBe(generated.backItems);
  });

  it("mengabaikan perubahan kosong agar Undo tidak terasa macet", () => {
    const history = createHistory(empty);
    expect(pushHistory(history, updateSide(empty, "tampak_depan", (i) => i))).toBe(history);
  });

  it("menggabungkan geseran slider beruntun menjadi satu langkah Undo", () => {
    let history = createHistory(empty);
    for (let t = 0; t < 10; t += 1) {
      history = pushHistory(history, { ...empty, frontItems: [item(`r${t}`)] }, "angle:a", t * 50);
    }
    expect(history.past).toHaveLength(1);
    expect(undoHistory(history).present).toBe(empty);

    const later = pushHistory(history, { ...empty }, "angle:a", 5000);
    expect(later.past).toHaveLength(2);
  });

  it("perubahan baru setelah undo membuang redo", () => {
    const history = undoHistory(pushHistory(createHistory(empty), { ...empty, selectedSize: "M" }));
    expect(history.future).toHaveLength(1);
    expect(pushHistory(history, { ...empty, selectedSize: "S" }).future).toHaveLength(0);
  });
});
