"use client";

import { Users, CalendarClock, History, PenTool } from "lucide-react";
import { PatientRecord } from "@/lib/patient-types";

interface PatientStatsProps {
  patients: PatientRecord[];
}

export function PatientStats({ patients }: PatientStatsProps) {
  const totalPatients = patients.length;

  const totalConsultations = patients.reduce(
    (acc, curr) => acc + (curr.visitHistory?.length || curr.totalVisits || 1),
    0
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingFollowUps = patients.filter(
    (p) => Boolean(p.nextFollowUpDate && p.nextFollowUpDate >= todayStr)
  ).length;
  const dueTodayCount = patients.filter(
    (p) => p.nextFollowUpDate === todayStr
  ).length;
  const overdueFollowUps = patients.filter(
    (p) => Boolean(p.nextFollowUpDate && p.nextFollowUpDate < todayStr)
  ).length;

  const currentMonthStr = todayStr.slice(0, 7);
  const newThisMonth = patients.filter((p) => {
    const createdMonth = (p.createdAt || p.visitDate || "").slice(0, 7);
    return createdMonth === currentMonthStr;
  }).length;

  const notepadCount = patients.filter(
    (p) =>
      Boolean(
        p.handwrittenNote ||
          p.handwrittenStrokes ||
          (p.extraFreeformNotes &&
            Object.values(p.extraFreeformNotes).some(Boolean))
      )
  ).length;

  const stats = [
    {
      label: "Registered Patients",
      value: totalPatients,
      subtext: `${newThisMonth} new this month`,
      icon: Users,
      iconColor: "text-[#C5A059]",
      iconBg: "bg-[#C5A059]/12 border-[#C5A059]/30",
      accentBar: "from-[#C5A059]/70 via-[#C5A059]/25 to-transparent",
    },
    {
      label: "Upcoming Follow-ups",
      value: upcomingFollowUps,
      subtext: dueTodayCount > 0 ? `${dueTodayCount} due today` : "Scheduled revisits",
      icon: CalendarClock,
      iconColor: "text-[#0E7C7B] dark:text-[#2DD4BF]",
      iconBg: "bg-[#0E7C7B]/12 border-[#0E7C7B]/30",
      accentBar: "from-[#0E7C7B]/70 via-[#0E7C7B]/25 to-transparent",
    },
    {
      label: "Total Consultations",
      value: totalConsultations,
      subtext: "Initial visits + revisits",
      icon: History,
      iconColor: "text-emerald-600 dark:text-[#34D399]",
      iconBg: "bg-emerald-500/12 border-emerald-500/30",
      accentBar: "from-emerald-500/60 via-emerald-500/20 to-transparent",
    },
    {
      label: "Notepad Charts",
      value: notepadCount,
      subtext:
        overdueFollowUps > 0
          ? `${overdueFollowUps} overdue follow-up${overdueFollowUps === 1 ? "" : "s"}`
          : "Handwritten clinical cases",
      icon: PenTool,
      iconColor: "text-amber-600 dark:text-amber-400",
      iconBg: "bg-amber-500/12 border-amber-500/30",
      accentBar: "from-amber-500/60 via-amber-500/20 to-transparent",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="group relative overflow-hidden p-4 sm:p-5 rounded-2xl border border-[#E8E1D5] dark:border-white/10 bg-white/85 dark:bg-[#0D1411]/85 backdrop-blur-xl shadow-xs dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C5A059]/40 hover:shadow-md"
          >
            <div
              className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${stat.accentBar}`}
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5C6B62] dark:text-[#A3ACA7] truncate">
                  {stat.label}
                </p>
                <div className="mt-2 text-2xl sm:text-3xl font-serif font-bold tabular-nums text-[#14221B] dark:text-[#FAF8F5]">
                  {stat.value}
                </div>
              </div>
              <div
                className={`p-2.5 rounded-xl border shrink-0 transition-transform duration-200 group-hover:scale-105 ${stat.iconBg}`}
              >
                <Icon className={`w-4 h-4 ${stat.iconColor}`} aria-hidden="true" />
              </div>
            </div>
            <p className="text-[11px] text-[#5C6B62] dark:text-[#A3ACA7] mt-2 font-medium">
              {stat.subtext}
            </p>
          </div>
        );
      })}
    </div>
  );
}
