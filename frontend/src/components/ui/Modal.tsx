import type { ReactNode } from 'react'

interface ModalProps {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  width?: number
}

export function Modal({ open, onClose, title, children, width = 600 }: ModalProps) {
  if (!open) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--color-bg-overlay)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card animate-fade-in"
        style={{ width, maxHeight: '90vh', overflow: 'auto', padding: 32, margin: 16 }}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, position: 'sticky', top: -32, paddingTop: 0, paddingBottom: 8, background: 'var(--color-bg-card)', zIndex: 1 }}>
            <h3 style={{ fontSize: 20, fontWeight: 700 }}>{title}</h3>
            <button className="btn-ghost" style={{ padding: 6 }} onClick={onClose}>
              ✕
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}
