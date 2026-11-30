import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function formatRelativeTime(dateString: string | null | undefined): string {
  if (!dateString) return ''
  const now = new Date()
  const date = new Date(dateString)
  const diffMs = now.getTime() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  return `${diffDays}d ago`
}

export function formatDate(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    ...(timeZone ? { timeZone } : {}),
  })
}

export function formatDateShort(dateStr: string | null | undefined, timeZone?: string): string {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  })
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// All supported US timezones
export const US_TIMEZONES = [
  { value: 'America/New_York',             label: 'Eastern Time (ET) - New York, Miami' },
  { value: 'America/Chicago',              label: 'Central Time (CT) - Chicago, Dallas' },
  { value: 'America/Denver',              label: 'Mountain Time (MT) - Denver, Salt Lake City' },
  { value: 'America/Phoenix',             label: 'Mountain Time no DST - Phoenix, Arizona' },
  { value: 'America/Los_Angeles',         label: 'Pacific Time (PT) - Los Angeles, Seattle' },
  { value: 'America/Anchorage',           label: 'Alaska Time (AKT) - Anchorage' },
  { value: 'Pacific/Honolulu',            label: 'Hawaii Time (HT) - Honolulu' },
  { value: 'America/Indiana/Indianapolis', label: 'Eastern Time no DST - Indianapolis' },
  { value: 'UTC',                          label: 'UTC' },
] as const

export type USTimezone = typeof US_TIMEZONES[number]['value']
