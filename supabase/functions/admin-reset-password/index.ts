
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors })
  }

  if (req.method !== 'POST') {
    return json({ error: 'Metode tidak diizinkan.' }, 405)
  }

  try {
    const url = Deno.env.get('SUPABASE_URL') || ''
    const publishableKeys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}')
    const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')
    const publishableKey = publishableKeys.default
    const secretKey = secretKeys.default

    if (!url || !publishableKey || !secretKey) {
      return json({ error: 'Konfigurasi API key Supabase belum lengkap.' }, 500)
    }

    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'Sesi login tidak ditemukan.' }, 401)
    }

    const caller = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    })

    const { data: { user }, error: userError } = await caller.auth.getUser()

    if (userError || !user) {
      return json({ error: 'Sesi login tidak valid.' }, 401)
    }

    const adminFetch: typeof fetch = async (input, init = {}) => {
      const headers = new Headers(init.headers)
      headers.delete('Authorization')
      return fetch(input, { ...init, headers })
    }

    const admin = createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: adminFetch },
    })

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('role,is_active')
      .eq('user_id', user.id)
      .maybeSingle()

    if (profileError) {
      return json({ error: 'Gagal memeriksa profil Admin.' }, 500)
    }

    if (profile?.role !== 'admin' || profile?.is_active !== true) {
      return json({ error: 'Hanya Admin Sekolah aktif yang boleh mereset password.' }, 403)
    }

    const body = await req.json()
    const userId = String(body.user_id || '').trim()
    const password = String(body.password || '')

    if (!userId || password.length < 8) {
      return json({ error: 'ID akun dan password minimal 8 karakter wajib diisi.' }, 400)
    }

    const { data: target, error: targetError } = await admin
      .from('profiles')
      .select('user_id,role,is_active')
      .eq('user_id', userId)
      .maybeSingle()

    if (targetError || !target) {
      return json({ error: 'Akun Wali Kelas tidak ditemukan.' }, 404)
    }

    if (target.role !== 'wali_kelas' || target.is_active !== true) {
      return json({ error: 'Reset hanya berlaku untuk akun Wali Kelas yang aktif.' }, 403)
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(
      userId,
      { password }
    )

    if (updateError) {
      return json({ error: 'Gagal mereset password: ' + updateError.message }, 400)
    }

    return json({ success: true, message: 'Password Wali Kelas berhasil direset.' })
  } catch (error) {
    console.error('admin_reset_password_error', error)
    return json({
      error: error instanceof Error ? error.message : 'Terjadi kesalahan.'
    }, 500)
  }
})
