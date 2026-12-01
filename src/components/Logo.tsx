export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden>
      <rect width="512" height="512" rx="116" fill="#0b0b0f" />
      <circle cx="256" cy="256" r="150" fill="none" stroke="#1f3a28" strokeWidth="54" />
      <path d="M256 106a150 150 0 1 1-141.4 100" fill="none" stroke="#34d35f" strokeWidth="54" strokeLinecap="round" />
      <path d="M190 286l42-46 34 30 58-70" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
