interface VitalisIconProps {
  className?: string;
}

/**
 * Custom Apothecary Mortar & Pestle mark for Vitalis — razor-sharp inline SVG
 * matching Dr. Sheetal's botanical teal (#0E7C7B / #2DD4BF) and brushed gold (#C5A059) palette.
 */
export function VitalisIcon({ className = "w-4 h-4" }: VitalisIconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M23.5 6.5L17.5 14"
        stroke="#C5A059"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M6.5 14.5H25.5C25.5 20.5 21.4 25.2 16 25.2C10.6 25.2 6.5 20.5 6.5 14.5Z"
        className="fill-[#0E7C7B]/20 stroke-[#0E7C7B] dark:fill-[#2DD4BF]/20 dark:stroke-[#2DD4BF]"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M11 27H21"
        className="stroke-[#0E7C7B] dark:stroke-[#2DD4BF]"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
