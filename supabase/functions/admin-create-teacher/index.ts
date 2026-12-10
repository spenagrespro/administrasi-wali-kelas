import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, 'Content-Type': 'application/json' },
  })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const publishableKeys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}')
    const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}')
    const publishableKey = publishableKeys.default
    const secretKey = secretKeys.default
    if (!url || !publishableKey || !secretKey) {
      return json({ error: 'Konfigurasi API key Supabase belum lengkap.' }, 500)
    }
    const authHeader = req.headers.get('Authorization') || ''
    const caller = createClient(url, publishableKey, { global: { headers: { Authorization: authHeader } } })
    const { data: { user }, error: userError } = await caller.auth.getUser()
    if (userError || !user) return json({ error: 'Sesi login tidak valid.' }, 401)

    const admin = createClient(url, secretKey)
    const { data: profile } = await admin.from('profiles').select('role,is_active').eq('user_id', user.id).maybeSingle()
    if (profile?.role !== 'admin' || profile?.is_active !== true) return json({ error: 'Hanya Admin Sekolah yang boleh menambahkan wali kelas.' }, 403)

    const body = await req.json()
    const email = String(body.email || '').trim().toLowerCase()
    const password = String(body.password || '')
    const fullName = String(body.full_name || '').trim()
    const requestedClassId = String(body.class_id || '').trim()
    let className = String(body.class_name || '').trim()
    let level = String(body.level || 'SMP').trim()
    let schoolYear = String(body.school_year || '2026/2027').trim()

    if (!email || !password || password.length < 8 || !fullName || (!requestedClassId && !className)) {
      return json({ error: 'Nama, email, kelas, dan kata sandi minimal 8 karakter wajib diisi.' }, 400)
    }

    // Validasi kelas sebelum membuat akun agar tidak meninggalkan akun yatim.
    let targetClass: any = null
    if (requestedClassId) {
      const { data, error } = await admin.from('classes').select('*').eq('id', requestedClassId).maybeSingle()
      if (error || !data) return json({ error: 'Kelas yang dipilih tidak ditemukan.' }, 404)
      if (data.teacher_user_id) return json({ error: `Kelas ${data.class_name} tahun ${data.school_year} sudah memiliki wali kelas.` }, 409)
      targetClass = data
      className = data.class_name
      level = data.level || level
      schoolYear = data.school_year || schoolYear
    } else {
      const { data: sameClass } = await admin.from('classes').select('id,teacher_user_id')
        .eq('class_name', className).eq('school_year', schoolYear).limit(1).maybeSingle()
      if (sameClass?.teacher_user_id) return json({ error: `Kelas ${className} tahun ${schoolYear} sudah memiliki wali kelas.` }, 409)
      if (sameClass) targetClass = sameClass
    }

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName },
    })
    if (createError || !created.user) return json({ error: createError?.message || 'Gagal membuat akun.' }, 400)

    const { error: profileError } = await admin.from('profiles').insert({
      user_id: created.user.id, email, full_name: fullName, role: 'wali_kelas', is_active: true,
    })
    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id)
      return json({ error: `Akun dibatalkan karena profil gagal dibuat: ${profileError.message}` }, 500)
    }

    let classRow: any = null
    let classError: { message: string } | null = null
    if (targetClass) {
      const result = await admin.from('classes').update({ teacher_user_id: created.user.id, teacher_name: fullName })
        .eq('id', targetClass.id).is('teacher_user_id', null).select().maybeSingle()
      classRow = result.data
      classError = result.error
      if (!classError && !classRow) classError = { message: 'Kelas baru saja ditugaskan ke akun lain. Muat ulang daftar kelas.' }
    } else {
      const result = await admin.from('classes').insert({
        class_name: className, level, school_year: schoolYear, teacher_user_id: created.user.id, teacher_name: fullName,
      }).select().single()
      classRow = result.data
      classError = result.error
    }
    if (classError || !classRow) {
      await admin.from('profiles').delete().eq('user_id', created.user.id)
      await admin.auth.admin.deleteUser(created.user.id)
      return json({ error: `Akun dibatalkan karena kelas gagal ditugaskan: ${classError?.message || 'Kelas tidak ditemukan.'}` }, 500)
    }

    // Pertahankan pengaturan kelas yang sudah ada; perbarui nama wali kelasnya.
    const { data: existingSettings } = await admin.from('class_settings').select('id')
      .eq('class_id', classRow.id).limit(1).maybeSingle()
    if (existingSettings) {
      await admin.from('class_settings').update({ teacher_name: fullName }).eq('id', existingSettings.id)
    } else {
      const { data: oldSettings } = await admin.from('class_settings').select('*').limit(1).maybeSingle()
      if (oldSettings) {
        const settings = { ...oldSettings, id: undefined, class_id: classRow.id, class_name: className,
          level, school_year: schoolYear, teacher_name: fullName, teacher_nip: null, created_at: undefined }
        const { error: settingsError } = await admin.from('class_settings').insert(settings)
        if (settingsError) return json({ warning: 'Akun dan kelas dibuat, tetapi pengaturan kelas belum tersalin.', class: classRow, detail: settingsError.message })
      }
    }
    return json({ success: true, class: classRow, teacher: { id: created.user.id, email, full_name: fullName } })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Terjadi kesalahan.' }, 500)
  }
})
