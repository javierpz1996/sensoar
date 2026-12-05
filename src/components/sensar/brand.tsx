export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center border border-ink bg-ink text-paper ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="size-[58%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4 8.5V5.75A1.75 1.75 0 0 1 5.75 4H8.5M15.5 4h2.75A1.75 1.75 0 0 1 20 5.75V8.5M20 15.5v2.75A1.75 1.75 0 0 1 18.25 20H15.5M8.5 20H5.75A1.75 1.75 0 0 1 4 18.25V15.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="square"
          opacity="0.9"
        />
        <rect x="9.5" y="9.5" width="5" height="5" fill="var(--brand)" />
      </svg>
    </span>
  )
}

export function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark className="size-8" />
      <div className="flex flex-col justify-center leading-none">
        <span className="font-display text-[22px] uppercase tracking-[0.02em]">
          SensoAR
        </span>
        <span className="mt-1 hidden font-mono text-[8px] uppercase tracking-[0.28em] text-muted-foreground sm:block">
          Visual notes
        </span>
      </div>
    </div>
  )
}
