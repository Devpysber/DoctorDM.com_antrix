import { ImageResponse } from 'next/og';

/**
 * Open Graph share cards (1200×630) for WhatsApp, LinkedIn, X and Facebook. Built from the
 * record's public fields only. No ratings, reviews or registration numbers.
 */
export const OG_SIZE = { width: 1200, height: 630 };
const BLUE = '#1f5fc4';
const NAVY = '#13283f';
const ACCENT = '#e0794a';

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx="9" fill={BLUE} />
      <path d="M13 8h6v5h5v6h-5v5h-6v-5H8v-6h5z" fill="white" opacity="0.95" />
      <circle cx="24.5" cy="24.5" r="5" fill={ACCENT} stroke="white" strokeWidth="1.5" />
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

export function shareImage(card: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  chips?: string[];
  badge?: string;
  sample?: boolean;
}) {
  const title = card.title.length > 70 ? `${card.title.slice(0, 67)}…` : card.title;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 64,
        background: `linear-gradient(135deg, #ffffff 0%, #eef4ff 60%, #dbe7ff 100%)`,
        color: NAVY,
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Mark size={56} />
        <div style={{ display: 'flex', fontSize: 36, fontWeight: 700 }}>
          Doctor<span style={{ color: BLUE }}>DM</span>
        </div>
        {card.sample && (
          <div
            style={{
              marginLeft: 'auto',
              padding: '6px 16px',
              borderRadius: 999,
              background: '#fff4e5',
              color: '#9a4b00',
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            SAMPLE DATA
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            fontSize: 26,
            fontWeight: 700,
            color: BLUE,
            textTransform: 'uppercase',
            letterSpacing: 2,
          }}
        >
          {card.eyebrow}
        </div>
        <div style={{ fontSize: title.length > 40 ? 60 : 72, fontWeight: 800, lineHeight: 1.1 }}>
          {title}
        </div>
        {card.subtitle && (
          <div style={{ fontSize: 32, color: '#46566b', lineHeight: 1.3 }}>{card.subtitle}</div>
        )}
        {!!card.chips?.length && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
            {card.chips.slice(0, 4).map((c) => (
              <div
                key={c}
                style={{
                  padding: '8px 18px',
                  borderRadius: 999,
                  background: 'white',
                  border: '2px solid #c9d8f5',
                  fontSize: 24,
                }}
              >
                {c}
              </div>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 24, color: '#46566b' }}>
          Find Healthcare. Verify Information. Stay Connected.
        </div>
        {card.badge && (
          <div
            style={{
              padding: '8px 20px',
              borderRadius: 999,
              background: '#e6f6ee',
              color: '#11643b',
              fontSize: 24,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                fill="none"
                stroke="#11643b"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>{card.badge}</span>
          </div>
        )}
      </div>
    </div>,
    OG_SIZE,
  );
}

export function logoImage(size: number) {
  return new ImageResponse(<Mark size={size} />, { width: size, height: size });
}
