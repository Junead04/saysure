// ===== Voxlet Type Definitions =====

export interface Tenant {
  id: string
  name: string
  email: string
  timezone?: string
  credits_balance?: number
  is_admin?: boolean
  email_verified?: boolean
  [key: string]: unknown
}

export interface Agent {
  id: string
  name: string
  language: string
  voice: string
  greeting: string
  system_prompt: string
  servicenow_credential_id?: string
  created_at?: string
  updated_at?: string
}

export interface PhoneNumber {
  number: string
  is_active: boolean
  agent_id?: string
  agent_name?: string
  created_at?: string
}

export interface AvailableNumber {
  phone_number: string
  region?: string
  monthly_cost?: number
}

export interface CallLog {
  id: string
  caller_number: string
  caller_name?: string | null
  called_number?: string
  agent_name?: string
  duration_seconds?: number
  started_at?: string
  ended_at?: string
  transcript?: TranscriptEntry[]
  sentiment?: 'positive' | 'neutral' | 'negative' | null
  summary?: string | null
}

export interface CallVolumeDay {
  date: string
  count: number
}

export interface SentimentBreakdown {
  positive: number
  neutral: number
  negative: number
  unclassified: number
}

export interface TranscriptEntry {
  role: 'agent' | 'user'
  content: string
  timestamp?: string
}

export interface ServiceNowCredential {
  id: string
  name: string
  instance_url: string
  created_at?: string
}

export interface CsatStats {
  avg_score: number | null
  total_rated: number
  distribution: Record<string, number>
}

export interface DashboardStats {
  total_calls_today: number
  total_calls_this_week: number
  avg_duration_seconds: number
  total_agents: number
  total_numbers: number
  recent_calls: CallLog[]
  call_volume_last_7_days: CallVolumeDay[]
  sentiment_breakdown: SentimentBreakdown
  csat: CsatStats
}

export interface CreditBalance {
  balance: string
}

export interface CreditTransaction {
  id: string
  type: 'usage' | 'bonus' | 'purchase'
  amount: string
  balance_after: string
  description?: string
  created_at?: string
}

export interface Recording {
  mp3_url?: string
  wav_url?: string
}

export interface TestResult {
  success: boolean
  message: string
}

export interface CreditPackage {
  id: number
  name: string
  credits: number
  minutes: string
  price: string
  perMinute: string
  popular: boolean
}
