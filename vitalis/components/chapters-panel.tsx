"use client";

import { X } from "lucide-react";
import type { RepertoryChapter, RepertoryRemedy } from "@vitalis/lib/repertory-types";

interface ChaptersPanelProps {
  chapters: RepertoryChapter[];
  activeChapterId: number;
  searchChapterId: number;
  isSearchScoping: boolean;
  leftFontLevel: 0 | 1 | 2 | 3;
  mobileVisible: boolean;
  filterRemedyQuery: string;
  filterRemedyId: number;
  matchingFilterRemedies: RepertoryRemedy[];
  selectedFilterRemedyAbbrev?: string;
  onHidePanel: () => void;
  onSelectAllChapters: () => void;
  onSelectChapter: (chapterId: number) => void;
  onFilterRemedyQueryChange: (val: string) => void;
  onSelectFilterRemedy: (rem: RepertoryRemedy) => void;
  onClearFilterRemedy: () => void;
}

/**
 * Unified Vitalis Repertory Chapter Sidebar.
 * Renders canonical anatomical and clinical chapters directly with no book/source switchers.
 */
export function ChaptersPanel({
  chapters,
  activeChapterId,
  searchChapterId,
  isSearchScoping,
  leftFontLevel,
  mobileVisible,
  filterRemedyQuery,
  filterRemedyId,
  matchingFilterRemedies,
  selectedFilterRemedyAbbrev,
  onHidePanel,
  onSelectAllChapters,
  onSelectChapter,
  onFilterRemedyQueryChange,
  onSelectFilterRemedy,
  onClearFilterRemedy,
}: ChaptersPanelProps) {
  const textSizeClass =
    leftFontLevel === 0
      ? "text-xs"
      : leftFontLevel === 1
      ? "text-[13px]"
      : leftFontLevel === 2
      ? "text-sm py-2"
      : "text-[15px] py-2";

  return (
    <aside
      className={`${
        mobileVisible ? "flex" : "hidden"
      } lg:flex w-40 sm:w-48 lg:w-[var(--ch-pct)] lg:min-w-[155px] lg:max-w-[300px] shrink-0 border-r border-[#E8E1D5] dark:border-white/10 bg-[#FAF8F5] dark:bg-[#090D0B] flex-col overflow-hidden`}
    >
      <div className="px-3 py-2 border-b border-[#E8E1D5] dark:border-white/10 flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#C5A059]">
          Chapters ({chapters.length})
        </span>
        <button
          type="button"
          onClick={onHidePanel}
          title="Collapse Chapters rail to gain reading space"
          className="hidden lg:inline-flex px-1.5 py-0.5 rounded text-[10px] font-semibold text-[#5C6B62] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          Hide
        </button>
      </div>

      {/* Reverse Remedy Filter */}
      <div className="p-2 border-b border-[#E8E1D5] dark:border-white/10 space-y-1">
        <input
          type="text"
          value={filterRemedyQuery}
          onChange={(e) => onFilterRemedyQueryChange(e.target.value)}
          placeholder="Filter by remedy (e.g. Ars.)"
          className="w-full h-7 px-2.5 rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#070908] text-[11px] focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
        />
        {filterRemedyId > 0 && (
          <div className="flex items-center justify-between px-2 py-1 rounded-md bg-[#0E7C7B]/15 text-[#0E7C7B] dark:text-[#2DD4BF] text-[10px] font-semibold">
            <span>Only: {selectedFilterRemedyAbbrev}</span>
            <button
              type="button"
              onClick={onClearFilterRemedy}
              aria-label="Clear remedy filter"
              className="cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        {matchingFilterRemedies.length > 0 && filterRemedyId === 0 && (
          <div className="max-h-36 overflow-y-auto rounded-lg border border-[#E8E1D5] dark:border-white/15 bg-white dark:bg-[#111814] shadow-lg divide-y divide-black/5 dark:divide-white/5">
            {matchingFilterRemedies.map((rem) => (
              <button
                key={rem.id}
                type="button"
                onClick={() => onSelectFilterRemedy(rem)}
                className="w-full px-2 py-1 text-left text-[11px] hover:bg-[#C5A059]/15 flex items-center justify-between cursor-pointer"
              >
                <span className="font-bold">{rem.abbrev}</span>
                <span className="text-[10px] opacity-70 truncate ml-1">
                  {rem.name}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Unified Chapter Tree List */}
      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {isSearchScoping && (
          <button
            type="button"
            onClick={onSelectAllChapters}
            className={`w-full px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${textSizeClass} ${
              searchChapterId === 0
                ? "bg-[#0E7C7B]/12 dark:bg-[#E5C583]/14 border-l-2 border-[#0E7C7B] dark:border-[#E5C583] text-[#0A5E5D] dark:text-[#E5C583] font-semibold"
                : "text-[#14221B] dark:text-[#D5DDD8] hover:bg-black/5 dark:hover:bg-white/5"
            }`}
          >
            <span className="truncate">All Chapters</span>
            <span
              className={`text-[10px] ml-1 shrink-0 ${
                searchChapterId === 0 ? "opacity-80" : "text-[#5C6B62] dark:text-[#808A85]"
              }`}
            >
              {chapters.length}
            </span>
          </button>
        )}

        {chapters.map((ch) => {
          const active = isSearchScoping
            ? ch.id === searchChapterId
            : ch.id === activeChapterId;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => onSelectChapter(ch.id)}
              className={`w-full px-2.5 py-1.5 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${textSizeClass} ${
                active
                  ? isSearchScoping
                    ? "bg-[#0E7C7B]/12 dark:bg-[#2DD4BF]/14 border-l-2 border-[#0E7C7B] dark:border-[#2DD4BF] text-[#0A5E5D] dark:text-[#2DD4BF] font-semibold"
                    : "bg-[#14221B]/[0.07] dark:bg-[#E5C583]/14 border-l-2 border-[#0E7C7B] dark:border-[#E5C583] text-[#14221B] dark:text-[#E5C583] font-semibold"
                  : "text-[#14221B] dark:text-[#D5DDD8] hover:bg-black/5 dark:hover:bg-white/5"
              }`}
            >
              <span className="truncate">{ch.name}</span>
              <span
                className={`text-[10px] ml-1 shrink-0 ${
                  active ? "opacity-80" : "text-[#5C6B62] dark:text-[#808A85]"
                }`}
              >
                {ch.rubricCount}
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
