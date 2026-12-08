// Public values only. The anon key is meant to ship in browsers: the database
// accepts nothing except the two secret-code functions (see supabase/schema.sql).
export const SUPABASE_URL = 'https://tcrtkzqqcpzksjzbtiew.supabase.co'
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRjcnRrenFxY3B6a3NqemJ0aWV3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2NTI2MzMsImV4cCI6MjExMTIyODYzM30.vbpZZwwpyZWcR5G98uAJfgOsvmV6m_SC7rXXkgiesbM'

// Serverless endpoint that turns a text prompt into a silhouette (holds the AI key).
// Leave empty until it is deployed; the app then hides the AI box.
export const GENERATE_URL = ''
