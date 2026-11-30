import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div style={{ textAlign: 'center', padding: '40px 20px' }}>
      {Icon && <Icon size={48} style={{ opacity: 0.3, marginBottom: 16 }} />}
      <h4 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{title}</h4>
      {description && (
        <p style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginBottom: 20 }}>
          {description}
        </p>
      )}
      {action}
    </div>
  )
}
