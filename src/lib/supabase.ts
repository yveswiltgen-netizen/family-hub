import { createClient } from '@supabase/supabase-js'

// The publishable key is meant to be public: row-level security in the database
// decides what a signed-in user can read or change.
const url = import.meta.env.VITE_SUPABASE_URL ?? 'https://qxgdlraosrivdtaewwoc.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_usHCbV6T67qBC4LZRlJ-YA_RDPA2ayl'

export const supabase = createClient(url, key)
