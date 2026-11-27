import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type {
  Contact, EventException, EventRow, HouseholdJob, InboxItem, Occasion, Person,
  PrepTemplate, Project, ProjectContact, SchoolHoliday, Task, Trip,
} from './types'

export interface Data {
  people: Person[]
  occasions: Occasion[]
  templates: PrepTemplate[]
  events: EventRow[]
  exceptions: EventException[]
  holidays: SchoolHoliday[]
  tasks: Task[]
  inbox: InboxItem[]
  projects: Project[]
  jobs: HouseholdJob[]
  contacts: Contact[]
  projectContacts: ProjectContact[]
  trips: Trip[]
}

const empty: Data = {
  people: [], occasions: [], templates: [], events: [], exceptions: [], holidays: [], tasks: [],
  inbox: [], projects: [], jobs: [], contacts: [], projectContacts: [], trips: [],
}

interface Ctx {
  data: Data
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
}

const DataContext = createContext<Ctx>({ data: empty, loading: true, error: null, refresh: async () => {} })

async function all<T>(table: string, select = '*', order?: string): Promise<T[]> {
  let q = supabase.from(table).select(select)
  if (order) q = q.order(order)
  const { data, error } = await q
  if (error) throw new Error(`${table}: ${error.message}`)
  return (data ?? []) as T[]
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [people, occasions, templates, events, exceptions, holidays, tasks, inbox, projects, jobs, contacts, projectContacts, trips] =
        await Promise.all([
          all<Person>('people', '*', 'sort'),
          all<Occasion>('occasions', '*', 'name'),
          all<PrepTemplate>('prep_templates', '*', 'sort'),
          all<EventRow>('events', '*, event_people(person_id)', 'start_date'),
          all<EventException>('event_exceptions'),
          all<SchoolHoliday>('school_holidays', '*', 'start_date'),
          all<Task>('tasks', '*', 'due_date'),
          all<InboxItem>('inbox_items', '*', 'created_at'),
          all<Project>('projects', '*', 'sort'),
          all<HouseholdJob>('household_jobs', '*', 'next_due'),
          all<Contact>('contacts', '*', 'name'),
          all<ProjectContact>('project_contacts'),
          all<Trip>('trips', '*, trip_people(person_id), trip_items(*)'),
        ])
      setData({ people, occasions, templates, events, exceptions, holidays, tasks, inbox, projects, jobs, contacts, projectContacts, trips })
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Create any due occasion prep tasks, then load (the daily job does this too)
    supabase.rpc('generate_prep_tasks').then(() => refresh())
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  return <DataContext.Provider value={{ data, loading, error, refresh }}>{children}</DataContext.Provider>
}

export function useData() {
  return useContext(DataContext)
}

/** Run a Supabase call, show an alert on error, refresh on success */
export async function mutate(
  refresh: () => Promise<void>,
  fn: () => PromiseLike<{ error: { message: string } | null }>,
): Promise<boolean> {
  const { error } = await fn()
  if (error) {
    alert(`Could not save: ${error.message}`)
    return false
  }
  await refresh()
  return true
}
