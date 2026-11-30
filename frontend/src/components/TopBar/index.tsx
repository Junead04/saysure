import { Search, Sun, Moon } from 'lucide-react'
import { useUiStore } from '../../stores/uiStore'

interface TopBarProps {
  title: string
}

export default function TopBar({ title }: TopBarProps) {
  const { theme, toggleTheme } = useUiStore()

  return (
    <div
      style={{
        height: 64,
        padding: '0 32px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--color-border)',
        background: 'var(--color-bg-secondary)',
        position: 'sticky',
        top: 0,
        zIndex: 40,
        transition: 'background 0.3s ease, border-color 0.3s ease',
      }}
    >
      <h2 style={{ fontSize: 18, fontWeight: 600 }}>{title}</h2>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            background: 'var(--color-bg-input)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--color-border)',
            minWidth: 280,
          }}
        >
          <Search size={15} color="var(--color-text-muted)" />
          <input
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--color-text-primary)',
              fontSize: 14,
              width: '100%',
            }}
            placeholder="Search transcripts, tickets, settings..."
          />
        </div>

        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          style={{
            width: 36,
            height: 36,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--color-bg-input)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            color: 'var(--color-accent)',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--color-accent-light)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--color-bg-input)' }}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </div>
  )
}
