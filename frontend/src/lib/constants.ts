import type { CreditPackage } from '../types'

// ===== Voice Options =====
export const VOICES = [
  { id: 'Puck', name: 'Puck', accent: 'American', gender: 'Male', style: 'Calm & Clear' },
  { id: 'Charon', name: 'Charon', accent: 'American', gender: 'Male', style: 'Deep & Authoritative' },
  { id: 'Kore', name: 'Kore', accent: 'American', gender: 'Female', style: 'Professional & Warm' },
  { id: 'Vale', name: 'Vale', accent: 'British', gender: 'Female', style: 'Friendly & Approachable' },
  { id: 'Fenrir', name: 'Fenrir', accent: 'American', gender: 'Male', style: 'Energetic & Direct' },
  { id: 'Aoede', name: 'Aoede', accent: 'American', gender: 'Female', style: 'Gentle & Soothing' },
] as const

// ===== Credit Packages =====
export const CREDIT_PACKAGES: CreditPackage[] = [
  { id: 1, name: 'Starter', credits: 500, minutes: '500 min', price: '$29', perMinute: '$0.058', popular: false },
  { id: 2, name: 'Pro', credits: 2000, minutes: '2,000 min', price: '$99', perMinute: '$0.049', popular: true },
  { id: 3, name: 'Business', credits: 10000, minutes: '10,000 min', price: '$399', perMinute: '$0.039', popular: false },
]

// ===== Package Key Mapping =====
export const PACKAGE_KEYS: Record<number, string> = { 1: 'starter', 2: 'pro', 3: 'business' }

// ===== API Base URL =====
export const API_URL = import.meta.env.VITE_API_URL || ''
