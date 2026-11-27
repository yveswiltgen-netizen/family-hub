export type Role = 'parent' | 'child' | 'family'
export type Category = 'school' | 'spillschoul' | 'activity' | 'social' | 'family' | 'travel' | 'other'
export type Recurrence = 'none' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'
export type Priority = 'low' | 'medium' | 'high'
export type ProjectStatus = 'idea' | 'planned' | 'in_progress' | 'done' | 'dropped'

export interface Person {
  id: string
  name: string
  role: Role
  in_household: boolean
  colour: string
  birth_month: number | null
  birth_day: number | null
  sort: number
}

export interface Occasion {
  id: string
  name: string
  kind: 'birthday' | 'celebration'
  rule: 'fixed' | 'easter_offset' | 'person_birthday'
  month: number | null
  day: number | null
  easter_offset: number | null
  person_id: string | null
  emoji: string | null
  active: boolean
}

export interface PrepTemplate {
  id: string
  occasion_id: string
  title: string
  days_before: number
  sort: number
}

export interface EventRow {
  id: string
  title: string
  category: Category
  start_date: string
  end_date: string
  all_day: boolean
  start_time: string | null
  end_time: string | null
  recurrence: Recurrence
  repeat_until: string | null
  skip_school_holidays: boolean
  responsible_id: string | null
  occasion_id: string | null
  party_invite: boolean
  notes: string | null
  trip_item_id: string | null
  event_people: { person_id: string }[]
}

export interface EventException {
  event_id: string
  occurrence_date: string
}

export interface SchoolHoliday {
  id: string
  name: string
  start_date: string
  end_date: string
}

export interface Task {
  id: string
  title: string
  notes: string | null
  due_date: string | null
  priority: Priority
  done_at: string | null
  assignee_id: string | null
  project_id: string | null
  occasion_id: string | null
  occurrence_date: string | null
  template_id: string | null
  created_at: string
}

export interface InboxItem {
  id: string
  body: string
  created_at: string
  processed_at: string | null
}

export interface Project {
  id: string
  title: string
  area: string | null
  status: ProjectStatus
  priority: Priority
  target_date: string | null
  notes: string | null
  sort: number
}

export interface HouseholdJob {
  id: string
  title: string
  area: string | null
  interval_months: number
  next_due: string
  last_done: string | null
  notes: string | null
}

export interface Contact {
  id: string
  name: string
  trade: string | null
  phone: string | null
  email: string | null
  website: string | null
  notes: string | null
}

export interface ProjectContact {
  project_id: string
  contact_id: string
}

export const CATEGORY_LABEL: Record<Category, string> = {
  school: 'School',
  spillschoul: 'Spillschoul',
  activity: 'Activity',
  social: 'Social',
  family: 'Family',
  travel: 'Travel',
  other: 'Other',
}

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  none: 'Does not repeat',
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  monthly: 'Monthly',
  yearly: 'Yearly',
}

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  idea: 'Idea',
  planned: 'Planned',
  in_progress: 'In progress',
  done: 'Done',
  dropped: 'Dropped',
}

export const PRIORITY_LABEL: Record<Priority, string> = { low: 'Low', medium: 'Medium', high: 'High' }

export type TripItemKind = 'flight' | 'hotel' | 'car' | 'train' | 'other'
export type TripItemStatus = 'to_review' | 'confirmed'

export interface TripItem {
  id: string
  trip_id: string
  kind: TripItemKind
  status: TripItemStatus
  title: string
  provider: string | null
  reference: string | null
  start_date: string
  start_time: string | null
  start_tz: string
  start_place: string | null
  end_date: string
  end_time: string | null
  end_tz: string
  end_place: string | null
  details: string | null
  source: string | null
}

export interface Trip {
  id: string
  title: string
  destination: string | null
  notes: string | null
  trip_people: { person_id: string }[]
  trip_items: TripItem[]
}

export const KIND_LABEL: Record<TripItemKind, string> = {
  flight: 'Flight',
  hotel: 'Hotel',
  car: 'Car rental',
  train: 'Train',
  other: 'Other',
}
