"use client";

import { useState } from "react";
import Image from "next/image";
import { Menu, X, Calendar } from "lucide-react";
import { navLinks, site } from "@/lib/site-config";
import { m, AnimatePresence } from "framer-motion";
import { ThemeToggle } from "./theme-toggle";

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <m.header
      initial={{ y: -28, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-2 sm:top-3 z-50 mx-auto w-full max-w-[1536px] px-3 sm:px-6 lg:px-10"
    >
      <nav className="w-full flex items-center justify-between rounded-full glass-nav-translucent px-3.5 sm:px-7 lg:px-10 py-2 sm:py-2.5 lg:py-3 transition-colors duration-300">

        {/* Brand with Prominent Logo & Typography */}
        <a
          href="#home"
          className="flex items-center gap-3 sm:gap-3.5 shrink-0 group mr-2 sm:mr-6 lg:mr-8 min-w-0"
          aria-label={site.name}
        >
          <div className="relative h-11 w-11 sm:h-12 sm:w-12 lg:h-13 lg:w-13 shrink-0 transition-transform duration-300 group-hover:scale-105 filter drop-shadow-[0_3px_14px_rgba(14,124,123,0.30)]">
            <Image
              src="/logo-concept-1-transparent.png"
              alt="Dr. Sheetal's Homoeopathy Clinic Logo"
              width={256}
              height={256}
              sizes="(max-width: 640px) 48px, (max-width: 1024px) 56px, 60px"
              unoptimized
              priority
              loading="eager"
              className="h-full w-full object-contain dark:drop-shadow-[0_0_14px_rgba(229,197,131,0.28)]"
            />
          </div>
          <span className="leading-tight shrink-0 flex flex-col justify-center">
            <span className="font-serif text-base sm:text-xl lg:text-2xl font-normal leading-tight text-[#14221B] dark:text-[#FAF8F5] whitespace-nowrap group-hover:text-[#0E7C7B] dark:group-hover:text-[#E5C583] transition-colors duration-300">
              Dr. Sheetal&apos;s
            </span>
            <span className="font-accent text-[8.5px] sm:text-[10.5px] lg:text-[11.5px] font-bold tracking-[0.22em] sm:tracking-[0.24em] text-[#0E7C7B] dark:text-[#E5C583] uppercase whitespace-nowrap mt-0.5 sm:mt-1">
              HOMOEOPATHY CLINIC
            </span>
          </span>
        </a>

        {/* Desktop Navigation Links */}
        <ul className="hidden xl:flex items-center gap-6 xl:gap-8 font-sans text-xs tracking-wider uppercase">
          {navLinks.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                className="group relative py-1 text-[#3D4E44] dark:text-[#A3ACA7] font-medium whitespace-nowrap transition-colors duration-200 hover:text-[#0E7C7B] dark:hover:text-[#FAF8F5]"
              >
                <span>{link.label}</span>
                <span className="absolute bottom-0 left-1/2 w-0 h-0.5 bg-[#0E7C7B] dark:bg-[#E5C583] transition-all duration-300 group-hover:w-full group-hover:left-0 rounded-full" />
              </a>
            </li>
          ))}
        </ul>

        {/* Right Action: Theme Toggle & Book Consultation Button */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Day / Night Theme Switcher */}
          <ThemeToggle />

          {/* Desktop Book Consultation Button */}
          <div className="hidden xl:flex items-center shrink-0">
            <a
              href={site.bookingUrl}
              className="btn-satin-emerald group inline-flex items-center gap-2 rounded-full px-6 sm:px-7 py-2.5 sm:py-3 font-sans text-xs font-semibold tracking-wider text-[#FAF8F5] uppercase transition-[transform,box-shadow,border-color] duration-300 whitespace-nowrap shrink-0 hover:-translate-y-0.5 active:scale-95 cursor-pointer will-change-transform"
            >
              <Calendar className="h-3.5 w-3.5 text-[#E5C583]" />
              <span>BOOK CONSULTATION</span>
            </a>
          </div>

          {/* Mobile & Tablet Drawer Button */}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close Navigation Menu" : "Open Navigation Menu"}
            className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#E8E1D5] dark:border-white/15 bg-white/80 dark:bg-[#14261D]/90 text-[#14221B] dark:text-[#E5C583] shadow-xs transition-[transform,border-color] duration-200 hover:scale-105 hover:border-[#0E7C7B] dark:hover:border-[#E5C583] active:scale-95 xl:hidden cursor-pointer"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <m.div
            id="mobile-menu"
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="glass-ceramic specular-border gloss-sheen absolute top-full left-3 right-3 sm:left-6 sm:right-6 mt-2.5 max-h-[80vh] overflow-y-auto rounded-3xl p-5 xl:hidden z-50 [transform:translate3d(0,0,0)]"
          >
            <ul className="flex flex-col gap-2">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-2xl px-4 py-3 text-xs font-medium tracking-wider text-[#14221B] dark:text-[#FAF8F5] uppercase transition-colors hover:bg-white/75 dark:hover:bg-white/10 hover:text-[#0E7C7B] dark:hover:text-[#E5C583]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li className="pt-2">
                <a
                  href={site.bookingUrl}
                  onClick={() => setOpen(false)}
                  className="btn-satin-emerald flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-xs font-medium tracking-wider text-[#FAF8F5] uppercase transition-[transform,box-shadow] duration-300 active:scale-95"
                >
                  <Calendar className="h-4 w-4 text-[#E5C583]" />
                  <span>Book Consultation</span>
                </a>
              </li>
            </ul>
          </m.div>
        )}
      </AnimatePresence>
    </m.header>
  );
}
