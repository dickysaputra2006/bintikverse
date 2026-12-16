import { loadBintikDataset } from "@/lib/dataLoader";
import { StudioApp } from "@/components/StudioApp";

export default async function HomePage() {
  const dataset = await loadBintikDataset();
  return <StudioApp dataset={dataset} />;
}
