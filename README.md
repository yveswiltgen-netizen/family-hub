# Family Hub

Family calendar, occasions, projects, to-dos and household admin.

- Frontend: React + Vite, hosted on Netlify
- Database, login and scheduled jobs: Supabase (Frankfurt, eu-central-1)
- iPhone calendar feed: Supabase Edge Function `ical` (read-only), managed in Settings

Every table has row-level security: only accounts listed in `members` can read or write.
