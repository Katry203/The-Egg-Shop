import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// المفاتيح دي بتظهر لأي حد يفتح الموقع، فلازم تكون المفتاح العام بس
function checkSupabaseEnv(env: Record<string, string>) {
  const url = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_KEY
  if (!url !== !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_KEY must be set together')
  if (!key) return
  const payload = key.split('.')[1]
  const isSecret = key.startsWith('sb_secret_') || (payload && Buffer.from(payload, 'base64url').toString().includes('service_role'))
  if (isSecret) throw new Error('VITE_SUPABASE_KEY is a SECRET key. Use the publishable / anon key instead.')
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  checkSupabaseEnv(loadEnv(mode, process.cwd(), 'VITE_'))
  return { plugins: [react()] }
})
