import { preload } from "react-dom";
import { loadBintikDataset } from "@/lib/dataLoader";
import { StudioApp } from "@/components/StudioApp";

export default async function HomePage() {
  const dataset = await loadBintikDataset();
  // Templat pertama diunduh bersama HTML, tidak menunggu JavaScript selesai.
  preload(dataset.polaPakaian.templates[0].tampilan.tampak_depan.svg_path, {
    as: "fetch",
    crossOrigin: "anonymous",
  });
  return <StudioApp dataset={dataset} />;
}
