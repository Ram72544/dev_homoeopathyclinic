import type { Metadata } from "next";
import { StudyReader } from "@vitalis/components/study-reader";

export const metadata: Metadata = {
  title: "Library",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function StudyMaterialPage({
  searchParams,
}: {
  searchParams: Promise<{ book?: string }>;
}) {
  const params = await searchParams;
  return <StudyReader initialBookId={params.book} />;
}
