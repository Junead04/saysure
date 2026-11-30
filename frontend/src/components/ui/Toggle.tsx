interface ToggleProps {
  enabled: boolean
  onChange?: (enabled: boolean) => void
}

export function Toggle({ enabled, onChange }: ToggleProps) {
  return (
    <div
      onClick={() => onChange?.(!enabled)}
      style={{
        width: 44,
        height: 24,
        borderRadius: 12,
        background: enabled ? 'var(--color-accent)' : 'var(--color-border)',
        position: 'relative',
        cursor: 'pointer',
        transition: 'background 0.2s ease',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: 'white',
          position: 'absolute',
          top: 3,
          left: enabled ? 23 : 3,
          transition: 'left 0.2s ease',
        }}
      />
    </div>
  )
}
