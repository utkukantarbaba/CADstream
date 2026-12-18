import type { Metadata } from "next";
import { Communities } from "@/components/Communities";

export const metadata: Metadata = { title: "Communities" };

export default function CommunitiesPage() {
  return <Communities />;
}
