import type { Metadata } from "next";
import { RepertoryStudio } from "@vitalis/components/repertory-studio";

export const metadata: Metadata = {
  title: "Vitalis — Homoeopathic Repertory & Case Analysis | Dr. Sheetal's Homoeopathy Clinic",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RepertoryPage() {
  return <RepertoryStudio />;
}
