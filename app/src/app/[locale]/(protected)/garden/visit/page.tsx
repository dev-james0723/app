import { notFound } from "next/navigation";
import { GARDEN_NEIGHBORHOOD_ENABLED } from "@/lib/garden/neighborhood-config";
import { GardenVisitExperience } from "@/components/garden/GardenVisitExperience";
export default function GardenVisitPage() { if (!GARDEN_NEIGHBORHOOD_ENABLED) notFound(); return <GardenVisitExperience />; }
