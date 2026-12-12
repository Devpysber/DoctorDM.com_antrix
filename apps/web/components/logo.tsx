import Link from 'next/link';

export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path d="M13 8h6v5h5v6h-5v5h-6v-5H8v-6h5z" fill="white" opacity="0.95" />
      <circle cx="24.5" cy="24.5" r="5" fill="var(--accent)" stroke="white" strokeWidth="1.5" />
      <path
        d="M22.3 24.6l1.5 1.5 2.9-3"
        fill="none"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2" aria-label="DoctorDM home">
      <span className="relative">
        <LogoMark />
        {/* Occasion theme logo badge: an emoji set through --occasion-badge, empty otherwise. */}
        <span className="occasion-badge" aria-hidden />
      </span>
      <span className="font-heading text-xl font-bold tracking-tight text-secondary">
        Doctor<span className="text-primary">DM</span>
      </span>
    </Link>
  );
}
