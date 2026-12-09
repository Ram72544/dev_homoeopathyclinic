import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Clinical Staff Portal | Dr. Sheetal's Homoeopathy Clinic",
  description: "Restricted administrative dashboard for authorized clinic staff.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F4EFE6] dark:bg-[#070908] text-[#14221B] dark:text-[#FAF8F5] transition-colors duration-300">
      {/* Admin Application Container */}
      <div className="w-full">
        {children}
      </div>
    </div>
  );
}
