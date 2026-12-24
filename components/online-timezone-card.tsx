"use client";

import { useMemo, useState } from "react";
import { Calendar, Clock } from "lucide-react";
import { ModernSelect } from "@/components/ui/modern-select";
import { ModernDatePicker } from "@/components/ui/modern-date-picker";

type SessionSpec = {
  id: string;
  label: string;
  istText: string;
  startHour: number;
  startMin: number;
  endHour: number;
  endMin: number;
  weekendOnly?: boolean;
  weekdayOnly?: boolean;
};

const OPD_SESSIONS: SessionSpec[] = [
  {
    id: "weekday-eve",
    label: "Mon–Fri Evening",
    istText: "6:30–9:30 PM IST",
    startHour: 18,
    startMin: 30,
    endHour: 21,
    endMin: 30,
    weekdayOnly: true,
  },
  {
    id: "weekend-morn",
    label: "Sat–Sun Morning",
    istText: "10:00 AM–1:00 PM IST",
    startHour: 10,
    startMin: 0,
    endHour: 13,
    endMin: 0,
    weekendOnly: true,
  },
  {
    id: "weekend-eve",
    label: "Sat–Sun Evening",
    istText: "6:30–9:30 PM IST",
    startHour: 18,
    startMin: 30,
    endHour: 21,
    endMin: 30,
    weekendOnly: true,
  },
];

const PRESET_ZONES: { value: string; label: string }[] = [
  { value: "Asia/Kolkata", label: "India (IST · Delhi)" },
  { value: "Europe/London", label: "UK (London)" },
  { value: "Asia/Dubai", label: "UAE (Dubai)" },
  { value: "America/New_York", label: "US East (New York)" },
  { value: "America/Chicago", label: "US Central (Chicago)" },
  { value: "America/Los_Angeles", label: "US West (Los Angeles)" },
  { value: "America/Toronto", label: "Canada (Toronto)" },
  { value: "Europe/Berlin", label: "Germany (Berlin)" },
  { value: "Europe/Paris", label: "France (Paris)" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Australia/Sydney", label: "Australia (Sydney)" },
  { value: "Pacific/Auckland", label: "New Zealand (Auckland)" },
];

const POPULAR_SET = new Set(PRESET_ZONES.map((z) => z.value));

function formatZoneLabel(tz: string): string {
  const parts = tz.split("/");
  const region = parts[0]?.replace(/_/g, " ") || tz;
  const city = parts.slice(1).join(" · ").replace(/_/g, " ");
  return city ? `${region} — ${city}` : region;
}

function buildAllTimeZoneOptions(): { value: string; label: string }[] {
  let supported: string[] = [];
  try {
    if (typeof Intl.supportedValuesOf === "function") {
      supported = Intl.supportedValuesOf("timeZone");
    }
  } catch {
    supported = [];
  }

  const extras = supported
    .filter((tz) => tz !== "Asia/Calcutta" && !POPULAR_SET.has(tz))
    .map((tz) => ({ value: tz, label: formatZoneLabel(tz) }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return [...PRESET_ZONES, ...extras];
}

function getTodayIstIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return "2026-12-24";
  }
}

function makeIstInstant(dateIso: string, hour: number, minute: number): Date {
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return new Date(`${dateIso}T${hh}:${mm}:00+05:30`);
}

function formatInZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function getDayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function getShortZoneName(date: Date, timeZone: string): string {
  if (timeZone === "Asia/Kolkata") return "IST";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    }).formatToParts(date);
    return parts.find((p) => p.type === "timeZoneName")?.value || timeZone;
  } catch {
    return timeZone;
  }
}

function getZoneOffsetSignature(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "shortOffset",
    }).formatToParts(date);
    return parts.find((p) => p.type === "timeZoneName")?.value || "";
  } catch {
    return "";
  }
}

function zoneObservesDst(timeZone: string, year: number): boolean {
  if (timeZone === "Asia/Kolkata") return false;
  const jan = getZoneOffsetSignature(new Date(Date.UTC(year, 0, 15, 12)), timeZone);
  const jul = getZoneOffsetSignature(new Date(Date.UTC(year, 6, 15, 12)), timeZone);
  return Boolean(jan && jul && jan !== jul);
}

function getDateWeekdayLabel(dateIso: string): { isWeekend: boolean; label: string; shortDay: string; year: number } {
  const d = makeIstInstant(dateIso, 12, 0);
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
  }).format(d);
  const prettyDate = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
  const isWeekend = weekday === "Saturday" || weekday === "Sunday";
  const parsedYear = Number(dateIso.slice(0, 4)) || 2026;
  return { isWeekend, label: `${weekday}, ${prettyDate}`, shortDay: weekday, year: parsedYear };
}

export function OnlineTimezoneCard() {
  const [activeZone, setSelectedZone] = useState<string>("Asia/Kolkata");
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIstIso());

  const isIst = activeZone === "Asia/Kolkata";

  const zoneOptions = useMemo(() => buildAllTimeZoneOptions(), []);

  const dateMeta = useMemo(() => getDateWeekdayLabel(selectedDate), [selectedDate]);

  const zoneShort = useMemo(() => {
    const sample = makeIstInstant(selectedDate, 18, 30);
    return getShortZoneName(sample, activeZone);
  }, [selectedDate, activeZone]);

  const observesDst = useMemo(
    () => zoneObservesDst(activeZone, dateMeta.year),
    [activeZone, dateMeta.year]
  );

  const computedRows = useMemo(() => {
    return OPD_SESSIONS.map((session) => {
      const start = makeIstInstant(selectedDate, session.startHour, session.startMin);
      const end = makeIstInstant(selectedDate, session.endHour, session.endMin);
      const localStart = formatInZone(start, activeZone);
      const localEnd = formatInZone(end, activeZone);
      const startDay = getDayKey(start, activeZone);
      const endDay = getDayKey(end, activeZone);
      const istDay = getDayKey(start, "Asia/Kolkata");

      let dayNote = "";
      if (!isIst) {
        if (startDay > istDay) dayNote = "next day";
        else if (startDay < istDay) dayNote = "prev day";
        else if (endDay > startDay) dayNote = "ends next day";
      }

      const isActiveForDate = session.weekendOnly
        ? dateMeta.isWeekend
        : session.weekdayOnly
        ? !dateMeta.isWeekend
        : true;

      return {
        ...session,
        localRange: `${localStart}–${localEnd}`,
        dayNote,
        isActiveForDate,
      };
    });
  }, [selectedDate, activeZone, dateMeta.isWeekend, isIst]);

  return (
    <div className="flex h-full flex-col justify-between glass-ceramic specular-border rounded-[1.5rem] p-4 sm:p-5 gap-2.5">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4.5 w-4.5 text-[#0E7C7B] dark:text-[#E5C583]" />
          <h2 className="font-serif text-lg sm:text-xl font-normal text-[#14221B] dark:text-[#FAF8F5]">
            Consultation Hours
          </h2>
        </div>

        {/* Aligned controls */}
        <div className="grid gap-2.5 sm:grid-cols-2 items-end">
          <div className="space-y-1.5">
            <span className="flex h-4 items-center text-[11px] font-semibold uppercase tracking-wider text-[#3B4E45] dark:text-[#D5DFDA]">
              Time zone
            </span>
            <ModernSelect
              value={activeZone}
              onChange={setSelectedZone}
              options={zoneOptions}
              ariaLabel="Select your time zone"
              placeholder="Select time zone"
            />
          </div>

          <div className="space-y-1.5">
            <span className="flex h-4 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#3B4E45] dark:text-[#D5DFDA]">
              <Calendar className="h-3 w-3" />
              Check date
            </span>
            <ModernDatePicker
              value={selectedDate}
              onChange={(val) => {
                if (val) setSelectedDate(val);
              }}
              placeholder="Select date..."
            />
          </div>
        </div>

        {/* Converted OPD schedule */}
        <div className="divide-y divide-[#EAE3DA] dark:divide-white/12 rounded-2xl border border-[#EAE3DA] dark:border-white/12 bg-white/85 dark:bg-[#121916] px-4">
          {computedRows.map((row) => (
            <div
              key={row.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 py-2"
            >
              <div>
                <p className="text-xs sm:text-sm font-medium text-[#14221B] dark:text-[#FAF8F5] flex flex-wrap items-center gap-2">
                  <span>{row.label}</span>
                  {row.isActiveForDate && (
                    <span className="rounded-full border border-[#0A5E5D]/25 dark:border-[#C9A66B]/45 bg-[#0E7C7B]/12 dark:bg-[#1B3B34] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0A5E5D] dark:text-[#F0D59B]">
                      On {dateMeta.shortDay}
                    </span>
                  )}
                </p>
                <p className="text-[11.5px] font-normal text-[#41534A] dark:text-[#BFCBC5] mt-0.5">
                  {isIst ? "Standard clinic hours" : row.istText}
                </p>
              </div>

              <div className="sm:text-right">
                <p className="text-sm sm:text-[15px] font-semibold text-[#0A5E5D] dark:text-[#F0D59B] whitespace-nowrap">
                  {row.localRange}
                </p>
                {row.dayNote && (
                  <p className="text-[11px] font-medium text-[#7D602B] dark:text-[#E2CE9C]">
                    {row.dayNote}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="text-[11px] font-normal text-[#41534A] dark:text-[#C5D1CB]">
        {isIst || !observesDst
          ? `${dateMeta.label} · ${zoneShort}`
          : `${dateMeta.label} · ${zoneShort} (daylight saving adjusted)`}
      </p>
    </div>
  );
}
