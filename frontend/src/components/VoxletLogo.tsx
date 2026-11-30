interface VoxletLogoProps {
  size?: number
  withWordmark?: boolean
  /** Wordmark color; defaults to the current text token so it adapts to theme. */
  wordmarkColor?: string
}

/** Voxlet brand mark: cobalt tile with a white waveform, plus optional wordmark. */
export default function VoxletLogo({
  size = 28,
  withWordmark = true,
  wordmarkColor = 'var(--color-text-primary)',
}: VoxletLogoProps) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.32 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        role="img"
        aria-label="Saysure"
        style={{ flexShrink: 0 }}
      >
        <rect width="32" height="32" rx="8" fill="#1d4ed8" />
        <rect x="6.6" y="11.5" width="3.2" height="9" rx="1.6" fill="#ffffff" />
        <rect x="11.8" y="7" width="3.2" height="18" rx="1.6" fill="#ffffff" />
        <rect x="17" y="9.5" width="3.2" height="13" rx="1.6" fill="#ffffff" />
        <rect x="22.2" y="12.5" width="3.2" height="7" rx="1.6" fill="#ffffff" />
      </svg>
      {withWordmark && (
        <span
          style={{
            fontFamily: 'var(--font-sans)',
            fontWeight: 650,
            fontSize: size * 0.68,
            letterSpacing: '-0.02em',
            color: wordmarkColor,
            lineHeight: 1,
          }}
        >
          Saysure
        </span>
      )}
    </span>
  )
}
