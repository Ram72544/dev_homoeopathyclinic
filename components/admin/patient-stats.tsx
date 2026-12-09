"use client";

import { Users, CalendarClock, History, Stethoscope } from "lucide-react";
import { PatientRecord } from "@/lib/patient-types";

interface PatientStatsProps {
  patients: PatientRecord[];
}

export function PatientStats({ patients }: PatientStatsProps) {
  const totalPatients = patients.length;

  const totalRevisits = patients.reduce(
    (acc, curr) => acc + (curr.visitHistory?.length || curr.totalVisits || 1),
    0
  );

  // Follow-ups scheduled in the future or within 14 days
  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingFollowUps = patients.filter((p) => {
    if (!p.nextFollowUpDate) return false;
    return p.nextFollowUpDate >= todayStr;
  }).length;

  // New cases this month
  const currentMonthStr = todayStr.slice(0, 7);
  const newThisMonth = patients.filter((p) => {
    const createdMonth = (p.createdAt || p.visitDate || "").slice(0, 7);
    return createdMonth === currentMonthStr;
  }).length;

  const stats = [
    {
      label: "Total Registered Patients",
      value: totalPatients,
      subtext: `${newThisMonth} new this month`,
      icon: Users,
      color: "text-[#C5A059]",
      bg: "bg-[#C5A059]/10 border-[#C5A059]/30",
    },
    {
      label: "Upcoming Follow-ups",
      value: upcomingFollowUps,
      subtext: "Scheduled revisits",
      icon: CalendarClock,
      color: "text-[#0E7C7B]",
      bg: "bg-[#0E7C7B]/10 border-[#0E7C7B]/30",
    },
    {
      label: "Total Consultations",
      value: totalRevisits,
      subtext: "Initial visits + revisits",
      icon: History,
      color: "text-[#34D399]",
      bg: "bg-emerald-500/10 border-emerald-500/30",
    },
    {
      label: "Active Patient Records",
      value: totalPatients,
      subtext: "Free Spark plan active",
      icon: Stethoscope,
      color: "text-amber-500",
      bg: "bg-amber-500/10 border-amber-500/30",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
      {stats.map((stat, idx) => {
        const Icon = stat.icon;
        return (
          <div
            key={idx}
            className="p-4 sm:p-5 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white/80 dark:bg-[#0D1411]/80 backdrop-blur-md shadow-sm transition-all hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-[#5C6B62] dark:text-[#A3ACA7]">
                {stat.label}
              </span>
              <div className={`p-2 rounded-xl border ${stat.bg}`}>
                <Icon className={`w-4 h-4 ${stat.color}`} />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-serif font-bold text-[#14221B] dark:text-[#FAF8F5]">
              {stat.value}
            </div>
            <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] mt-1 font-medium">
              {stat.subtext}
            </p>
          </div>
        );
      })}
    </div>
  );
}
