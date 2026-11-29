import { AiVideo } from "@/components/aivideo/AiVideo";

/** Drugi korak: oddaja zahteve za izbrano družino. */
export default async function AiVideoDruzinaStran({ params }: PageProps<"/admin/ai-video/[druzina]">) {
  const { druzina } = await params;
  return <AiVideo key={druzina} druzinaId={Number(druzina)} />;
}
