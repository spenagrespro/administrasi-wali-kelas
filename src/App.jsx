import React,{useEffect,useMemo,useState} from 'react';
import {supabase,configured} from './supabase';
import {LayoutDashboard,Users,ClipboardCheck,BookOpen,CalendarDays,GraduationCap,ShieldAlert,Trophy,Settings,LogOut,Search,Plus,Download,Upload,Menu,X,Trash2,Pencil,RefreshCw,FileSpreadsheet,FileText,School,HeartPulse,UserPlus,ShieldCheck} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const nav=[
 ['Dashboard','dashboard',LayoutDashboard],['Data Siswa','students',Users],['Absensi','attendance',ClipboardCheck],
 ['Catatan Perkembangan','development',BookOpen],['Pelanggaran & Pembinaan','discipline',ShieldAlert],
 ['Prestasi','achievements',Trophy],['Rekap Nilai','grades',GraduationCap],['Jadwal Pelajaran','schedule',CalendarDays],
 ['Laporan Siswa','reports',FileText],['Pengaturan','settings',Settings]
];
const modules={
 students:{title:'Data Siswa',table:'students',fields:[['nis','NIS'],['nisn','NISN'],['name','Nama lengkap'],['birth_place','Tempat lahir'],['birth_date','Tanggal lahir','date'],['gender','Jenis kelamin','select',['Laki-laki','Perempuan']],['address','Alamat','textarea'],['parent_name','Nama orang tua'],['parent_phone','Telepon orang tua']]},
 attendance:{title:'Absensi Harian',table:'attendance',fields:[['attendance_date','Tanggal','date'],['student_id','ID siswa'],['status','Status','select',['Hadir','Sakit','Izin','Alpa']],['note','Keterangan','textarea']]},
 development:{title:'Catatan Perkembangan',table:'student_notes',fields:[['student_id','ID siswa'],['note_date','Tanggal','date'],['category','Kategori','select',['Akademik','Perilaku','Sosial','Lainnya']],['note','Catatan','textarea']]},
 discipline:{title:'Pelanggaran & Pembinaan',table:'discipline',fields:[['student_id','Siswa'],['event_date','Tanggal','date'],['type','Jenis','select',['Pelanggaran','Pembinaan']],['category','Kategori','select',['Kedisiplinan','Kehadiran','Akademik','Etika dan Sikap','Kerapian','Lainnya']],['severity','Tingkat','select',['Ringan','Sedang','Berat']],['description','Uraian','textarea'],['action_taken','Tindak lanjut','textarea'],['status','Status tindak lanjut','select',['Belum ditindaklanjuti','Dalam proses','Selesai']],['follow_up_date','Tanggal tindak lanjut','date']]},
 achievements:{title:'Prestasi Siswa',table:'achievements',fields:[['student_id','ID siswa'],['event_date','Tanggal','date'],['achievement','Prestasi'],['level','Tingkat','select',['Sekolah','Kecamatan','Kabupaten/Kota','Provinsi','Nasional','Internasional']],['category','Kategori','select',['Akademik','Nonakademik']]]},
 grades:{title:'Rekap Nilai',table:'grades',fields:[['student_id','ID siswa'],['subject','Mata pelajaran'],['semester','Semester'],['score','Nilai','number'],['notes','Keterangan','textarea']]},
 schedule:{title:'Jadwal Pelajaran',table:'schedules',fields:[['day','Hari','select',['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu']],['start_time','Mulai','time'],['end_time','Selesai','time'],['subject','Mata pelajaran'],['teacher','Guru pengampu'],['room','Ruang']]},
};

function ParentPortal({profile,account,onSignOut,notify}){
 const [student,setStudent]=useState(null);
 const [classInfo,setClassInfo]=useState(null);
 const [data,setData]=useState({
  attendance:[],notes:[],discipline:[],achievements:[],grades:[],schedules:[]
 });
 const [signed,setSigned]=useState({});
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState('');
 const [newPassword,setNewPassword]=useState('');
 const [confirmPassword,setConfirmPassword]=useState('');
 const [passwordBusy,setPasswordBusy]=useState(false);

 useEffect(()=>{
  loadParentData();
 },[account?.student_id]);

 async function loadParentData(){
  if(!account?.student_id)return;
  setBusy(true);
  setError('');

  try{
   const {data:child,error:childError}=await supabase
    .from('students')
    .select('*')
    .eq('id',account.student_id)
    .maybeSingle();

   if(childError)throw childError;
   if(!child)throw new Error('Data siswa tidak ditemukan.');

   setStudent(child);

   let cls=null;
   if(child.class_id){
    const result=await supabase.from('classes')
     .select('*').eq('id',child.class_id).maybeSingle();
    if(result.error)throw result.error;
    cls=result.data;
   }
   setClassInfo(cls);

   const specs=[
    ['attendance','attendance','attendance_date'],
    ['notes','student_notes','note_date'],
    ['discipline','discipline','event_date'],
    ['achievements','achievements','event_date'],
    ['grades','grades','created_at']
   ];

   const results=await Promise.all(specs.map(async ([key,table,col])=>{
    let q=supabase.from(table).select('*')
     .eq('student_id',account.student_id);

    if(key==='notes'||key==='discipline'){
     q=q.eq('parent_visible',true);
    }

    if(key!=='grades')q=q.order(col,{ascending:false});

    const {data,error}=await q;
    if(error)throw error;
    return [key,data||[]];
   }));

   let schedules=[];
   if(cls?.id){
    const result=await supabase.from('schedules')
     .select('*').eq('class_id',cls.id);
    if(result.error)throw result.error;
    schedules=result.data||[];
   }

   const next={...Object.fromEntries(results),schedules};
   setData(next);

   const paths=[...new Set(next.achievements
    .flatMap(r=>[r.photo_path,r.certificate_path])
    .filter(Boolean))];

   if(paths.length){
    const result=await supabase.storage
     .from('achievement-documents')
     .createSignedUrls(paths,3600);

    const map={};
    (result.data||[]).forEach(x=>{
     if(x.path&&x.signedUrl)map[x.path]=x.signedUrl;
    });
    setSigned(map);
   }else{
    setSigned({});
   }
  }catch(e){
   setError(e.message||'Gagal memuat data anak.');
  }finally{
   setBusy(false);
  }
 }

 async function changeParentPassword(e){
  e.preventDefault();

  if(newPassword.length<8){
   notify('Password baru minimal 8 karakter.');
   return;
  }
  if(newPassword!==confirmPassword){
   notify('Konfirmasi password tidak sama.');
   return;
  }

  setPasswordBusy(true);
  try{
   const {data:result,error}=await supabase.functions.invoke(
    'parent-change-password',
    {body:{new_password:newPassword}}
   );

   if(error)throw error;
   if(result?.error)throw new Error(result.error);

   notify('Password berhasil diubah.');
   window.location.reload();
  }catch(e){
   notify('Gagal mengubah password: '+e.message);
  }finally{
   setPasswordBusy(false);
  }
 }

 if(busy)return <div className="setup"><div className="setup-card">
  <h2>Memuat data anak...</h2><p>Mohon tunggu sebentar.</p>
 </div></div>;

 return <div className="app-shell" style={{display:'block',padding:20}}>
  <header className="topbar">
   <div>
    <h2>Portal Orang Tua</h2>
    <p>Informasi perkembangan putra/putri Anda.</p>
   </div>
   <button className="secondary" onClick={onSignOut}>Keluar</button>
  </header>

  {account.must_change_password&&
   <section className="panel">
    <h3>Ganti Password Awal</h3>
    <p>Silakan ganti password yang diberikan sekolah sebelum melanjutkan.</p>
    <form onSubmit={changeParentPassword}>
     <label>Password baru
      <input type="password" minLength="8" required
       value={newPassword}
       onChange={e=>setNewPassword(e.target.value)}/>
     </label>
     <label>Ulangi password baru
      <input type="password" minLength="8" required
       value={confirmPassword}
       onChange={e=>setConfirmPassword(e.target.value)}/>
     </label>
     <button className="primary" disabled={passwordBusy}>
      {passwordBusy?'Menyimpan...':'Simpan Password'}
     </button>
    </form>
   </section>
  }

  {error&&<div className="notice">{error}</div>}

  {student&&<>
   <section className="panel">
    <h3>Identitas Siswa</h3>
    <h2>{student.name}</h2>
    <p>NISN: {student.nisn||'—'}</p>
    <p>NIS: {student.nis||'—'}</p>
    <p>Kelas: {classInfo?.class_name||'—'}</p>
    <p>Tahun Pelajaran: {classInfo?.school_year||'—'}</p>
   </section>

   <section className="panel">
    <h3>Absensi</h3>
    <p>Total catatan absensi: {data.attendance.length}</p>
    {data.attendance.map(r=><p key={r.id}>
     {r.attendance_date} — {r.status}
     {r.note?' · '+r.note:''}
    </p>)}
   </section>

   <section className="panel">
    <h3>Rekap Nilai</h3>
    {data.grades.map(r=><p key={r.id}>
     {r.subject} — {r.score}
     {r.semester?' · '+r.semester:''}
    </p>)}
   </section>

   <section className="panel">
    <h3>Catatan Perkembangan</h3>
    {data.notes.map(r=><p key={r.id}>
     {r.note_date} — {r.category}: {r.note}
    </p>)}
    {!data.notes.length&&<p>Belum ada catatan yang dibagikan.</p>}
   </section>

   <section className="panel">
    <h3>Pelanggaran dan Pembinaan</h3>
    {data.discipline.map(r=><p key={r.id}>
     {r.event_date} — {r.type}: {r.description}
     {r.action_taken?' · Tindak lanjut: '+r.action_taken:''}
    </p>)}
    {!data.discipline.length&&<p>Belum ada catatan yang dibagikan.</p>}
   </section>

   <section className="panel">
    <h3>Prestasi</h3>
    {data.achievements.map(r=><div key={r.id} style={{marginBottom:16}}>
     <b>{r.achievement}</b>
     <p>{r.event_date} · {r.level} · {r.category}</p>
     {r.photo_path&&signed[r.photo_path]&&
      <p><a href={signed[r.photo_path]} target="_blank" rel="noreferrer">Lihat foto prestasi</a></p>}
     {r.certificate_path&&signed[r.certificate_path]&&
      <p><a href={signed[r.certificate_path]} target="_blank" rel="noreferrer">Lihat sertifikat</a></p>}
    </div>)}
    {!data.achievements.length&&<p>Belum ada prestasi.</p>}
   </section>

   <section className="panel">
    <h3>Jadwal Pelajaran</h3>
    {data.schedules.map(r=><p key={r.id}>
     {r.day} · {r.start_time}–{r.end_time} · {r.subject}
     {r.teacher?' · '+r.teacher:''}
    </p>)}
   </section>
  </>}
 </div>;
}

function App(){
 const [session,setSession]=useState(null),[email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [loginMode,setLoginMode]=useState('staff');
const [nisn,setNisn]=useState('');
const [parentAccount,setParentAccount]=useState(null);
 const [profile,setProfile]=useState(null),[assignedClass,setAssignedClass]=useState(null),[profileLoading,setProfileLoading]=useState(false);
 const [page,setPage]=useState('dashboard'),[rows,setRows]=useState([]),[students,setStudents]=useState([]),[loading,setLoading]=useState(false);
const [passwordModal,setPasswordModal]=useState(false);
const [passwordForm,setPasswordForm]=useState({old:'',next:'',confirm:''});
const [passwordBusy,setPasswordBusy]=useState(false);

async function changePassword(){
  const {old,next,confirm}=passwordForm;

  if(!old||!next||!confirm){
    notify('Semua kolom password wajib diisi.');
    return;
  }

  if(next.length<8){
    notify('Password baru minimal 8 karakter.');
    return;
  }

  if(next!==confirm){
    notify('Konfirmasi password baru tidak sama.');
    return;
  }

  setPasswordBusy(true);

  try{
    const {data,error:userError}=await supabase.auth.getUser();
    if(userError||!data.user?.email){
      notify('Gagal memeriksa akun yang sedang login.');
      return;
    }

    const {error:loginError}=await supabase.auth.signInWithPassword({
      email:data.user.email,
      password:old
    });

    if(loginError){
      notify('Password lama tidak sesuai.');
      return;
    }

    const {error}=await supabase.auth.updateUser({
      password:next
    });

    if(error){
      notify('Gagal mengubah password: '+error.message);
      return;
    }

    notify('Password berhasil diubah.');
    setPasswordForm({old:'',next:'',confirm:''});
    setPasswordModal(false);
  }finally{
    setPasswordBusy(false);
  }
}

 const [query,setQuery]=useState(''),[modal,setModal]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState({}),[mobile,setMobile]=useState(false);
 const [settings,setSettings]=useState({school_name:'Nama Sekolah',level:'SMA',class_name:'X-A',teacher_name:'Nama Wali Kelas',semester:'Ganjil',school_year:'2026/2027',accent:'#173b32'});
 const [message,setMessage]=useState('');
 const [importOpen,setImportOpen]=useState(false),[importRows,setImportRows]=useState([]),[importIssues,setImportIssues]=useState([]),[importBusy,setImportBusy]=useState(false),[importFileName,setImportFileName]=useState('');
 useEffect(()=>{if(!configured)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe()},[]);
 useEffect(()=>{if(session)loadProfile();else{setProfile(null);setAssignedClass(null)}},[session]);

async function loadProfile(){
  setProfileLoading(true);

  const {data,error}=await supabase
    .from('profiles')
    .select('*')
    .eq('user_id',session.user.id)
    .maybeSingle();

  if(error||!data){
    setProfile({
      role:'unconfigured',
      error:error?.message||'Profil akun belum terdaftar. Hubungi Admin Sekolah.'
    });
    setParentAccount(null);
    setProfileLoading(false);
    return;
  }

  setProfile(data);

  // Khusus akun Orang Tua
  if(data.role==='orang_tua'){
    setAssignedClass(null);

    const {data:account,error:accountError}=await supabase
      .from('student_parent_accounts')
      .select('student_id,username_nisn,must_change_password,is_active')
      .eq('user_id',session.user.id)
      .maybeSingle();

    if(accountError||!account||!account.is_active){
      setParentAccount(null);
      setProfile({
        ...data,
        error:accountError?.message||'Data akun Orang Tua tidak ditemukan atau tidak aktif.'
      });
    }else{
      setParentAccount(account);
    }

    setProfileLoading(false);
    return;
  }

  setParentAccount(null);

  let cls=null;

  if(data.role==='wali_kelas'){
    const result=await supabase
      .from('classes')
      .select('*')
      .eq('teacher_user_id',session.user.id)
      .maybeSingle();

    cls=result.data||null;
    setAssignedClass(cls);
  }else{
    setAssignedClass(null);
  }

  setProfileLoading(false);

  if(data.is_active){
    await loadStudents();
    await loadSettings(cls);
  }
}
 useEffect(()=>{if(session && modules[page])loadModule()},[page,session]);

async function loadSettings(classOverride=assignedClass){
  if(!classOverride)return;

  const {data,error}=await supabase
    .from('class_settings')
    .select('*')
    .eq('class_id',classOverride.id)
    .limit(1)
    .maybeSingle();

  if(error){
    notify('Gagal memuat pengaturan: '+error.message);
    return;
  }

  if(data){
    setSettings(s=>({...s,...data}));
  }
}
 async function loadStudents(){const {data,error}=await supabase.from('students').select('*').order('name');if(!error)setStudents(data||[]);}
 async function loadModule(){setLoading(true);const table=modules[page]?.table;if(table){const {data,error}=await supabase.from(table).select('*').order('created_at',{ascending:false});if(error)notify(error.message);else setRows(data||[]);}setLoading(false);}
 function notify(s){setMessage(s);setTimeout(()=>setMessage(''),3500)}
 
async function signIn(e){
  e.preventDefault();

  if(loginMode==='parent'){
    try{
      const {data,error}=await supabase.functions.invoke('parent-login',{
        body:{nisn:nisn.trim(),password}
      });

      if(error)throw error;
      if(!data?.access_token||!data?.refresh_token){
        throw new Error(data?.error||'Login orang tua gagal.');
      }

      const {error:sessionError}=await supabase.auth.setSession({
        access_token:data.access_token,
        refresh_token:data.refresh_token
      });

      if(sessionError)throw sessionError;
    }catch(error){
      notify(error.message||'Login orang tua gagal.');
    }
    return;
  }

  const {error}=await supabase.auth.signInWithPassword({email,password});
  if(error)notify(error.message);
}

 async function signUp(){notify('Pembuatan akun hanya dapat dilakukan oleh Admin Sekolah. Silakan hubungi administrator.')}

 function downloadStudentTemplate(){
  const headers=['NIS','NISN','Nama Lengkap','Tempat Lahir','Tanggal Lahir','Jenis Kelamin','Alamat','Nama Orang Tua','Telepon Orang Tua'];
  const example=['1001','0098765432','Contoh Nama Siswa','Surabaya','2012-05-17','Laki-laki','Jl. Contoh No. 1','Nama Orang Tua','081234567890'];
  const ws=XLSX.utils.aoa_to_sheet([headers,example]);ws['!cols']=headers.map(()=>({wch:22}));
  const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Data Siswa');XLSX.writeFile(wb,'template-import-data-siswa.xlsx');
 }
 function excelDate(value){
  if(value===undefined||value===null||value==='')return null;
  if(typeof value==='number'){const d=XLSX.SSF.parse_date_code(value);return d?`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`:null}
  const v=String(value).trim();if(!v)return null;if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
  const m=v.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);return m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:null;
 }
 async function readStudentExcel(file){
  try{
   setImportFileName(file.name);setImportRows([]);setImportIssues([]);
   const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false}),ws=wb.Sheets[wb.SheetNames[0]];
   const raw=XLSX.utils.sheet_to_json(ws,{defval:'',raw:true});
   if(!raw.length){notify('File Excel belum berisi baris data.');return}
   const aliases={nis:['nis'],nisn:['nisn'],name:['nama lengkap','nama','name'],birth_place:['tempat lahir','birth place'],birth_date:['tanggal lahir','birth date'],gender:['jenis kelamin','gender'],address:['alamat','address'],parent_name:['nama orang tua','orang tua','parent name'],parent_phone:['telepon orang tua','no hp orang tua','nomor hp orang tua','parent phone']};
   const normalized=raw.map((r,index)=>{
    const keys=Object.keys(r),get=field=>{const k=keys.find(key=>aliases[field].includes(String(key).trim().toLowerCase()));return k===undefined?'':r[k]};
    const g=String(get('gender')||'').trim().toLowerCase();
    return {__row:index+2,nis:String(get('nis')||'').trim(),nisn:String(get('nisn')||'').trim(),name:String(get('name')||'').trim(),birth_place:String(get('birth_place')||'').trim(),birth_date:excelDate(get('birth_date')),gender:['l','laki-laki','laki laki','male'].includes(g)?'Laki-laki':['p','perempuan','female'].includes(g)?'Perempuan':'',address:String(get('address')||'').trim(),parent_name:String(get('parent_name')||'').trim(),parent_phone:String(get('parent_phone')||'').trim()};
   }).filter(r=>Object.entries(r).some(([k,v])=>k!=='__row'&&v!==''&&v!==null));
   const issues=[],seenNis=new Set(),seenNisn=new Set();
   normalized.forEach(r=>{
    if(!r.name)issues.push(`Baris ${r.__row}: Nama lengkap wajib diisi.`);
    if(r.nis&&seenNis.has(r.nis))issues.push(`Baris ${r.__row}: NIS ${r.nis} ganda di dalam file.`);
    if(r.nisn&&seenNisn.has(r.nisn))issues.push(`Baris ${r.__row}: NISN ${r.nisn} ganda di dalam file.`);
    if(r.nis)seenNis.add(r.nis);if(r.nisn)seenNisn.add(r.nisn);
   });
   setImportRows(normalized);setImportIssues(issues);if(!normalized.length)notify('Tidak ada data siswa yang dapat dibaca dari file.');
  }catch(e){notify(`File Excel tidak dapat dibaca: ${e.message}`)}
 }
 async function importStudents(){
  if(!importRows.length||importIssues.length)return;setImportBusy(true);
  try{
   const {data:existing,error}=await supabase.from('students').select('nis,nisn');if(error)throw error;
   const nisSet=new Set((existing||[]).map(s=>String(s.nis||'').trim()).filter(Boolean)),nisnSet=new Set((existing||[]).map(s=>String(s.nisn||'').trim()).filter(Boolean));
   const ready=[],duplicates=[];
   importRows.forEach(r=>{if((r.nis&&nisSet.has(r.nis))||(r.nisn&&nisnSet.has(r.nisn)))duplicates.push(r);else{ready.push({nis:r.nis||null,nisn:r.nisn||null,name:r.name,birth_place:r.birth_place||null,birth_date:r.birth_date,gender:r.gender||null,address:r.address||null,parent_name:r.parent_name||null,parent_phone:r.parent_phone||null,class_id:assignedClass.id});if(r.nis)nisSet.add(r.nis);if(r.nisn)nisnSet.add(r.nisn)}});
   if(!ready.length){notify(`Tidak ada data baru. ${duplicates.length} baris duplikat dilewati.`);return}
   for(let i=0;i<ready.length;i+=100){const {error:insertError}=await supabase.from('students').insert(ready.slice(i,i+100));if(insertError)throw insertError}
   await loadStudents();await loadModule();setImportOpen(false);setImportRows([]);setImportIssues([]);setImportFileName('');
   notify(`${ready.length} siswa berhasil diimpor. ${duplicates.length} duplikat dilewati. Data lama tidak dihapus.`);
  }catch(e){notify(`Import gagal: ${e.message}. Data yang sudah ada tidak dihapus.`)}finally{setImportBusy(false)}
 }
 async function save(){const table=modules[page].table;const payload={...form,class_id:assignedClass.id};delete payload.id;delete payload.created_at;const result=editing?await supabase.from(table).update(payload).eq('id',editing.id):await supabase.from(table).insert(payload);if(result.error){notify(result.error.message);return}setModal(false);setEditing(null);setForm({});loadModule();if(page==='students')loadStudents();notify('Data berhasil disimpan.')}
 async function remove(id){if(page==='students'){const row=rows.find(r=>r.id===id);if(!row)return;if(!confirm(`Nonaktifkan siswa ${row.name}? Riwayat administrasinya tetap tersimpan.`))return;const {error}=await supabase.from('students').update({is_active:false}).eq('id',id);if(error)notify(`Gagal menonaktifkan siswa: ${error.message}`);else{notify('Siswa berhasil dinonaktifkan. Riwayat tetap tersimpan.');await loadStudents();await loadModule()}return}if(!confirm('Hapus data ini? Tindakan ini tidak dapat dibatalkan.'))return;const {error}=await supabase.from(modules[page].table).delete().eq('id',id);if(error)notify(error.message);else loadModule()}
 function exportExcel(){const ws=XLSX.utils.json_to_sheet(rows);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Data');XLSX.writeFile(wb,`${page}-${new Date().toISOString().slice(0,10)}.xlsx`)}
 function exportPdf(){const doc=new jsPDF({orientation:'landscape'});doc.text(`${settings.school_name} - ${modules[page]?.title||'Laporan'}`,14,15);autoTable(doc,{startY:22,head:[Object.keys(rows[0]||{})],body:rows.map(r=>Object.values(r).map(v=>String(v??'')))});doc.save(`${page}.pdf`)}
 async function saveSchool(){const payload={...settings,class_id:assignedClass.id};const {data}=await supabase.from('class_settings').select('id').eq('class_id',assignedClass.id).limit(1).maybeSingle();const result=data?await supabase.from('class_settings').update(payload).eq('id',data.id):await supabase.from('class_settings').insert(payload);notify(result.error?.message||'Pengaturan tersimpan.')}
 async function backup(){const tables=['class_settings','students','attendance','student_notes','discipline','achievements','grades','schedules'];const backup={created_at:new Date().toISOString(),version:1};for(const t of tables){const {data,error}=await supabase.from(t).select('*');if(error){notify(`Backup gagal pada ${t}: ${error.message}`);return}backup[t]=data}const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`backup-wali-kelas-${Date.now()}.json`;a.click();URL.revokeObjectURL(a.href)}
 async function restore(file){try{const b=JSON.parse(await file.text());for(const t of ['class_settings','students','attendance','student_notes','discipline','achievements','grades','schedules']){if(!Array.isArray(b[t]))continue;const {error}=await supabase.from(t).upsert(b[t]);if(error)throw Error(`${t}: ${error.message}`)}await loadStudents();await loadModule();notify('Pemulihan selesai. Periksa kembali data yang dipulihkan.')}catch(e){notify(`Pemulihan gagal: ${e.message}`)}}
 if(!configured)return <div className="setup"><div className="setup-card"><div className="brand-mark"><School/></div><h1>Administrasi Wali Kelas</h1><p>Hubungkan aplikasi ke proyek Supabase Anda untuk mulai menyimpan data secara permanen.</p><ol><li>Buat proyek di <a href="https://supabase.com/dashboard" target="_blank">Supabase Dashboard</a>.</li><li>Salin Project URL dan publishable/anon key.</li><li>Salin <code>.env.example</code> menjadi <code>.env</code>, lalu isi kedua nilainya.</li><li>Jalankan SQL dari folder <code>supabase/schema.sql</code>.</li><li>Jalankan <code>npm install</code> lalu <code>npm run dev</code>.</li></ol><p className="warning">Belum terhubung: data belum dapat disimpan. Jangan masukkan data siswa sebelum konfigurasi selesai.</p></div></div>;

if(!session)return <div className="login-wrap"><form className="login-card" onSubmit={signIn}>
  <div className="brand-mark"><School/></div>
  <h1>Administrasi Wali Kelas</h1>
  <p>Masuk untuk mengakses administrasi sekolah.</p>

  <div className="toolbar-actions">
    <button type="button" className={loginMode==='staff'?'primary':'secondary'} onClick={()=>{setLoginMode('staff');setPassword('')}}>Admin / Wali Kelas</button>
    <button type="button" className={loginMode==='parent'?'primary':'secondary'} onClick={()=>{setLoginMode('parent');setPassword('')}}>Orang Tua</button>
  </div>

  {loginMode==='staff'?<>
    <label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
  </>:<>
    <label>NISN Siswa<input type="text" inputMode="numeric" pattern="[0-9]{10}" maxLength="10" required value={nisn} onChange={e=>setNisn(e.target.value)} placeholder="Masukkan 10 digit NISN"/></label>
  </>}

  <label>Kata sandi<input type="password" minLength={loginMode==='parent'?8:6} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
  <button type="submit" className="primary full">Masuk</button>
  {message&&<p className="notice">{message}</p>}
</form></div>;
 if(profileLoading||!profile)return <div className="setup"><div className="setup-card"><h2>Memeriksa akun...</h2><p>Mohon tunggu sebentar.</p></div></div>;
 if(profile.role==='unconfigured'||!profile.is_active)return <div className="setup"><div className="setup-card"><h2>Akun belum memiliki akses</h2><p>{profile.error||'Akun dinonaktifkan. Hubungi Admin Sekolah.'}</p><button className="secondary" onClick={()=>supabase.auth.signOut()}>Keluar</button></div></div>;
 if(profile.role==='admin')return <AdminConsole profile={profile} onSignOut={()=>supabase.auth.signOut()} notify={notify}/>;
if(profile.role==='orang_tua')return <ParentPortal profile={profile} account={parentAccount} onSignOut={()=>supabase.auth.signOut()} notify={notify}/>; 
 if(!assignedClass)return <div className="setup"><div className="setup-card"><h2>Kelas belum ditugaskan</h2><p>Akun wali kelas Anda belum dihubungkan dengan kelas. Hubungi Admin Sekolah.</p><button className="secondary" onClick={()=>supabase.auth.signOut()}>Keluar</button></div></div>;
 const current=modules[page],filtered=rows.filter(r=>(page!=='students'||r.is_active!==false)&&JSON.stringify(r).toLowerCase().includes(query.toLowerCase()));
 const activeStudents=students.filter(s=>s.is_active!==false);const stats={total:activeStudents.length,male:activeStudents.filter(s=>s.gender==='Laki-laki').length,female:activeStudents.filter(s=>s.gender==='Perempuan').length};
 async function attendanceStats(){const {data}=await supabase.from('attendance').select('status');return data||[]}
 return <div className="app-shell"><aside className={`sidebar ${mobile?'open':''}`}><div className="side-brand"><div className="brand-mark small"><School/></div><div><b>{settings.school_name}</b><small>Administrasi Kelas</small></div><button className="icon-btn close-mobile" onClick={()=>setMobile(false)}><X/></button></div><div className="class-chip">{settings.class_name} · {settings.school_year}</div><nav>{nav.map(([label,id,Icon])=><button key={id} className={page===id?'nav-item active':'nav-item'} onClick={()=>{setPage(id);setMobile(false)}}><Icon size={18}/><span>{label}</span></button>)}</nav><button className="nav-item" onClick={()=>{
  setPasswordForm({old:'',next:'',confirm:''});
  setPasswordModal(true);
}}>
  Ubah Password
</button><button className="nav-item logout" onClick={()=>supabase.auth.signOut()}><LogOut size={18}/>Keluar</button></aside>

{passwordModal&&
  <div className="overlay" onClick={()=>setPasswordModal(false)}>
    <form className="modal" onSubmit={e=>{
      e.preventDefault();
      changePassword();
    }} onClick={e=>e.stopPropagation()}>
      <div className="modal-head">
        <h3>Ubah Password</h3>
        <button type="button" className="icon-btn"
          onClick={()=>setPasswordModal(false)}>
          <X/>
        </button>
      </div>

      <label>Password Lama
        <input type="password" required
          value={passwordForm.old}
          onChange={e=>setPasswordForm({...passwordForm,old:e.target.value})}/>
      </label>

      <label>Password Baru
        <input type="password" required minLength={8}
          value={passwordForm.next}
          onChange={e=>setPasswordForm({...passwordForm,next:e.target.value})}/>
      </label>

      <label>Ulangi Password Baru
        <input type="password" required minLength={8}
          value={passwordForm.confirm}
          onChange={e=>setPasswordForm({...passwordForm,confirm:e.target.value})}/>
      </label>

      <div className="modal-actions">
        <button type="button" className="secondary"
          onClick={()=>setPasswordModal(false)}>
          Batal
        </button>
        <button type="submit" className="primary" disabled={passwordBusy}>
          {passwordBusy?'Menyimpan...':'Simpan Password'}
        </button>
      </div>
    </form>
  </div>
}

 <main className="main"><header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMobile(true)}><Menu/></button><div><span className="eyebrow">{settings.level} · {settings.semester} {settings.school_year}</span><h2>{current?.title||nav.find(n=>n[1]===page)?.[0]}</h2></div><div className="top-actions"><span className="user-pill">{session.user.email}</span></div></header>
 {message&&<div className="toast">{message}</div>}
 {page==='dashboard'?<Dashboard students={students} settings={settings} setPage={setPage}/>:page==='settings'?<section className="panel"><h3>Pengaturan Sekolah & Kelas</h3>
<div className="form-grid">
  {[
    ['school_name','Nama sekolah'],
    ['level','Jenjang'],
    ['class_name','Kelas'],
    ['teacher_name','Nama wali kelas'],
    ['semester','Semester'],
    ['school_year','Tahun pelajaran'],
    ['accent','Warna utama']
  ].map(([k,l])=>(
    <label key={k}>
      {l}

      {k==='level'?(
        <select
          value={settings[k]}
          onChange={e=>setSettings({...settings,[k]:e.target.value})}
        >
          {['PAUD','TK','SD','SMP','SMA','SMK'].map(v=>(
            <option key={v}>{v}</option>
          ))}
        </select>
      ):k==='semester'?(
        <select
          value={settings[k]}
          onChange={e=>setSettings({...settings,[k]:e.target.value})}
        >
          <option>Ganjil</option>
          <option>Genap</option>
        </select>
      ):k==='accent'?(
        <div style={{
          display:'flex',
          alignItems:'center',
          gap:'12px',
          marginTop:'6px'
        }}>
          <input
            type="color"
            value={settings.accent||'#17634F'}
            onChange={e=>setSettings({...settings,accent:e.target.value})}
            style={{
              width:'75px',
              height:'46px',
              padding:'4px',
              cursor:'pointer'
            }}
          />
          <span style={{
            fontWeight:'600',
            fontSize:'14px'
          }}>
            {(settings.accent||'#17634F').toUpperCase()}
          </span>
        </div>
      ):(
        <input
          type="text"
          value={settings[k]||''}
          onChange={e=>setSettings({...settings,[k]:e.target.value})}
        />
      )}
    </label>
  ))}
</div>
<button className="primary" onClick={saveSchool}>Simpan pengaturan</button><hr/><h3>Backup & Pemulihan</h3><p className="muted">Backup mencakup data sekolah, siswa, absensi, catatan, prestasi, nilai, dan jadwal.</p><div className="toolbar"><button className="secondary" onClick={backup}><Download size={16}/> Unduh backup JSON</button><label className="secondary upload"><Upload size={16}/> Pulihkan backup<input hidden type="file" accept="application/json" onChange={e=>e.target.files[0]&&restore(e.target.files[0])}/></label></div><p className="muted small-note">Simpan salinan backup di lokasi aman. Pemulihan menggunakan upsert dan tidak otomatis menghapus data yang tidak ada dalam file.</p></section>:page==='reports'?<Reports students={students} settings={settings}/>:page==='attendance'?<AttendancePage students={students} settings={settings} notify={notify} classId={assignedClass.id}/>:page==='development'?<DevelopmentPage students={students} settings={settings} notify={notify} classId={assignedClass.id}/>:page==='discipline'?<DisciplinePage students={students} settings={settings} notify={notify} classId={assignedClass.id}/>:page==='achievements'?<AchievementsPage students={students} settings={settings} notify={notify} classId={assignedClass.id}/>:page==='grades'?<GradesPage students={students} settings={settings} notify={notify} classId={assignedClass.id}/>:page==='schedule'?<SchedulePage settings={settings} notify={notify} classId={assignedClass.id}/>:<section className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Cari data..." value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="toolbar-actions">{page==='students'&&<button className="secondary" onClick={()=>{setImportOpen(true);setImportRows([]);setImportIssues([])}}><Upload size={16}/> Import Excel</button>}<button className="secondary" onClick={exportExcel}><FileSpreadsheet size={16}/> Excel</button><button className="secondary" onClick={exportPdf}><FileText size={16}/> PDF</button><button className="primary" onClick={()=>{setEditing(null);setForm({});setModal(true)}}><Plus size={17}/> Tambah</button></div></div>{loading?<p>Memuat data...</p>:<div className="table-wrap"><table><thead><tr>{(current?.fields||[]).map(f=><th>{f[1]}</th>)}<th>Aksi</th></tr></thead><tbody>{filtered.map(r=><tr key={r.id}>{current.fields.map(f=><td>{f[0]==='student_id'?(students.find(s=>s.id===r.student_id)?.name||r.student_id):String(r[f[0]]??'—')}</td>)}<td><div className="row-actions"><button className="icon-btn" title="Edit" onClick={()=>{setEditing(r);setForm(r);setModal(true)}}><Pencil size={16}/></button><button className="icon-btn danger" title={page==='students'?'Nonaktifkan siswa':'Hapus'} onClick={()=>remove(r.id)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{!filtered.length&&<div className="empty">Belum ada data. Klik Tambah untuk memulai.</div>}</div>}</section>}
 <footer>© {new Date().getFullYear()} Administrasi Wali Kelas · Data tersimpan di Supabase</footer></main>

 {importOpen&&<div className="overlay" onClick={()=>!importBusy&&setImportOpen(false)}><section className="modal import-modal" onClick={e=>e.stopPropagation()}>
  <div className="modal-head"><h3>Import Data Siswa dari Excel</h3><button className="icon-btn" onClick={()=>!importBusy&&setImportOpen(false)}><X/></button></div>
  <p className="muted">Unggah file .xlsx atau .xls. Unduh template agar nama kolom sesuai.</p>
  <div className="import-actions"><button className="secondary" onClick={downloadStudentTemplate}><Download size={16}/> Unduh template Excel</button><label className="secondary upload"><Upload size={16}/> Pilih file Excel<input hidden type="file" accept=".xlsx,.xls" onChange={e=>e.target.files?.[0]&&readStudentExcel(e.target.files[0])}/></label></div>
  {importFileName&&<p className="muted">File: <b>{importFileName}</b></p>}
  {importRows.length>0&&<>
   <div className="import-summary"><b>{importRows.length} baris terbaca</b><span>{importIssues.length?`${importIssues.length} masalah perlu diperbaiki`:'Tidak ditemukan kesalahan format'}</span></div>
   {importIssues.length>0&&<div className="import-errors">{importIssues.slice(0,12).map((x,i)=><div key={i}>{x}</div>)}{importIssues.length>12&&<div>…dan {importIssues.length-12} masalah lainnya.</div>}</div>}
   <div className="table-wrap import-preview"><table><thead><tr><th>Baris</th><th>NIS</th><th>NISN</th><th>Nama</th><th>Jenis kelamin</th><th>Tanggal lahir</th></tr></thead><tbody>{importRows.slice(0,12).map(r=><tr key={r.__row}><td>{r.__row}</td><td>{r.nis||'—'}</td><td>{r.nisn||'—'}</td><td>{r.name||'—'}</td><td>{r.gender||'—'}</td><td>{r.birth_date||'—'}</td></tr>)}</tbody></table></div>
   <p className="muted">Pratinjau maksimal 12 baris. NIS/NISN yang sudah terdaftar akan dilewati. Data lama tidak dihapus atau ditimpa.</p>
  </>}
  <div className="modal-actions"><button className="secondary" disabled={importBusy} onClick={()=>setImportOpen(false)}>Batal</button><button className="primary" disabled={!importRows.length||importIssues.length>0||importBusy} onClick={importStudents}>{importBusy?'Mengimpor...':`Import ${importRows.length} baris`}</button></div>
 </section></div>}
 {modal&&<div className="overlay" onClick={()=>setModal(false)}><form className="modal" onSubmit={e=>{e.preventDefault();save()}} onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{editing?'Edit':'Tambah'} {current.title}</h3><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><div className="form-grid">{current.fields.map(([key,label,type,opts])=><label>{label}{type==='select'?<select required={['status','gender'].includes(key)} value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}><option value="">Pilih...</option>{opts.map(o=><option>{o}</option>)}</select>:key==='student_id'?<select value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}><option value="">Pilih siswa...</option>{students.filter(s=>s.is_active!==false).map(s=><option value={s.id}>{s.name} ({s.nis||'tanpa NIS'})</option>)}</select>:type==='textarea'?<textarea value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/>:<input required={['name','attendance_date','status','subject'].includes(key)} type={type||'text'} value={form[key]??''} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>)}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Batal</button><button className="primary">Simpan</button></div></form></div>}
 </div>
}
function AttendancePage({students,settings,notify,classId}){
 const today=new Date().toISOString().slice(0,10);
 const [mode,setMode]=useState('Harian'),[date,setDate]=useState(today),[month,setMonth]=useState(today.slice(0,7));
 const [semester,setSemester]=useState(settings.semester||'Ganjil'),[schoolYear,setSchoolYear]=useState(settings.school_year||'2026/2027');
const [records,setRecords]=useState([]),[draft,setDraft]=useState({}),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[signed,setSigned]=useState({}); const [search,setSearch]=useState('');
 const range=useMemo(()=>{
  if(mode==='Harian')return {from:date,to:date};
  if(mode==='Bulanan'){const [y,m]=month.split('-').map(Number);const last=new Date(y,m,0).getDate();return {from:`${month}-01`,to:`${month}-${String(last).padStart(2,'0')}`}}
  const [first,second]=schoolYear.split('/').map(Number);const y1=Number.isFinite(first)?first:new Date().getFullYear();const y2=Number.isFinite(second)?second:y1+1;
  return semester==='Ganjil'?{from:`${y1}-07-01`,to:`${y1}-12-31`}:{from:`${y2}-01-01`,to:`${y2}-06-30`};
 },[mode,date,month,semester,schoolYear]);
 useEffect(()=>{let active=true;setLoading(true);supabase.from('attendance').select('*').gte('attendance_date',range.from).lte('attendance_date',range.to).order('attendance_date',{ascending:false}).then(({data,error})=>{if(!active)return;if(error)notify(error.message);else{setRecords(data||[]);if(mode==='Harian'){const map={};(data||[]).forEach(r=>{map[r.student_id]={status:r.status,note:r.note||''}});setDraft(map)}}setLoading(false)});return()=>{active=false}},[range.from,range.to,mode]);
 const counts=['Hadir','Sakit','Izin','Alpa'].map(status=>({status,count:records.filter(r=>r.status===status).length}));
 const perStudent=students.map(student=>{const own=records.filter(r=>r.student_id===student.id);return {...student,Hadir:own.filter(r=>r.status==='Hadir').length,Sakit:own.filter(r=>r.status==='Sakit').length,Izin:own.filter(r=>r.status==='Izin').length,Alpa:own.filter(r=>r.status==='Alpa').length,total:own.length}}).filter(s=>`${s.name} ${s.nis||''}`.toLowerCase().includes(search.toLowerCase()));
 async function saveDaily(){if(!students.length){notify('Tambahkan data siswa terlebih dahulu.');return}setBusy(true);try{const {data:existing,error}=await supabase.from('attendance').select('id,student_id').eq('attendance_date',date);if(error)throw error;const byStudent=new Map((existing||[]).map(r=>[r.student_id,r.id]));const updates=[],inserts=[];for(const student of students){const item=draft[student.id];if(!item?.status)continue;const payload={student_id:student.id,attendance_date:date,status:item.status,note:item.note||null,class_id:classId};const id=byStudent.get(student.id);if(id)updates.push({id,...payload});else inserts.push(payload)}for(const item of updates){const {id,...payload}=item;const {error}=await supabase.from('attendance').update(payload).eq('id',id);if(error)throw error}if(inserts.length){const {error}=await supabase.from('attendance').insert(inserts);if(error)throw error}const {data,error:readError}=await supabase.from('attendance').select('*').gte('attendance_date',range.from).lte('attendance_date',range.to).order('attendance_date',{ascending:false});if(readError)throw readError;setRecords(data||[]);notify(`Absensi ${date} berhasil disimpan.`)}catch(e){notify(`Gagal menyimpan absensi: ${e.message}`)}finally{setBusy(false)}}
 function exportSummary(){const data=perStudent.map(s=>({'NIS':s.nis||'', 'Nama':s.name,'Hadir':s.Hadir,'Sakit':s.Sakit,'Izin':s.Izin,'Alpa':s.Alpa,'Total tercatat':s.total}));const ws=XLSX.utils.json_to_sheet(data);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Rekap Absensi');XLSX.writeFile(wb,`rekap-absensi-${mode.toLowerCase()}-${range.from}.xlsx`)}
 function pdfSummary(){const doc=new jsPDF({orientation:'landscape'});doc.text(settings.school_name||'Sekolah',14,14);doc.text(`Rekap Absensi ${mode} | ${range.from} s.d. ${range.to}`,14,22);autoTable(doc,{startY:28,head:[['NIS','Nama','Hadir','Sakit','Izin','Alpa','Total']],body:perStudent.map(s=>[s.nis||'',s.name,s.Hadir,s.Sakit,s.Izin,s.Alpa,s.total])});doc.save(`rekap-absensi-${mode.toLowerCase()}.pdf`)}
 return <div className="attendance-page">
  <section className="panel"><div className="panel-title"><h3>Rekap Absensi</h3><div className="toolbar-actions"><button className="secondary" onClick={exportSummary}><FileSpreadsheet size={16}/> Excel</button><button className="secondary" onClick={pdfSummary}><FileText size={16}/> PDF</button></div></div>
   <div className="toolbar" style={{justifyContent:'flex-start',flexWrap:'wrap'}}><div className="toolbar-actions">{['Harian','Bulanan','Semester'].map(v=><button key={v} className={mode===v?'primary':'secondary'} onClick={()=>setMode(v)}>{v}</button>)}</div>{mode==='Harian'?<label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>:mode==='Bulanan'?<label>Bulan<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>:<><label>Semester<select value={semester} onChange={e=>setSemester(e.target.value)}><option>Ganjil</option><option>Genap</option></select></label><label>Tahun pelajaran<input value={schoolYear} onChange={e=>setSchoolYear(e.target.value)} placeholder="2026/2027"/></label></>}</div>
   <p className="muted">Periode rekap: {range.from} sampai {range.to}</p>
   <div className="stat-grid">{counts.map(c=><div className="stat-card" key={c.status}><div className="stat-icon"><ClipboardCheck size={18}/></div><span>{c.status}</span><strong>{c.count}</strong></div>)}</div>
   {loading?<p>Memuat rekap...</p>:<div className="table-wrap"><table><thead><tr><th>NIS</th><th>Nama Siswa</th><th>Hadir</th><th>Sakit</th><th>Izin</th><th>Alpa</th><th>Total</th></tr></thead><tbody>{perStudent.map(s=><tr key={s.id}><td>{s.nis||'—'}</td><td>{s.name}</td><td>{s.Hadir}</td><td>{s.Sakit}</td><td>{s.Izin}</td><td>{s.Alpa}</td><td>{s.total}</td></tr>)}</tbody></table>{!perStudent.length&&<div className="empty">Belum ada data siswa atau absensi pada periode ini.</div>}</div>}
  </section>
  {mode==='Harian'&&<section className="panel"><div className="panel-title"><h3>Input Absensi Harian</h3><span className="muted">Tanggal: {date}</span></div><div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Cari nama atau NIS..." value={search} onChange={e=>setSearch(e.target.value)}/></div><button className="primary" disabled={busy||loading} onClick={saveDaily}>{busy?'Menyimpan...':'Simpan absensi hari ini'}</button></div><div className="table-wrap"><table><thead><tr><th>NIS</th><th>Nama Siswa</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>{students.filter(s=>`${s.name} ${s.nis||''}`.toLowerCase().includes(search.toLowerCase())).map(s=><tr key={s.id}><td>{s.nis||'—'}</td><td>{s.name}</td><td><select value={draft[s.id]?.status||''} onChange={e=>setDraft(d=>({...d,[s.id]:{...d[s.id],status:e.target.value}}))}><option value="">Belum diisi</option>{['Hadir','Sakit','Izin','Alpa'].map(v=><option key={v}>{v}</option>)}</select></td><td><input value={draft[s.id]?.note||''} placeholder="Opsional" onChange={e=>setDraft(d=>({...d,[s.id]:{...d[s.id],note:e.target.value}}))}/></td></tr>)}</tbody></table>{!students.length&&<div className="empty">Belum ada siswa. Tambahkan siswa terlebih dahulu.</div>}</div><p className="muted">Status yang dibiarkan “Belum diisi” tidak akan disimpan. Jika absensi siswa pada tanggal yang sama sudah ada, data tersebut diperbarui, bukan dibuat ganda.</p></section>}
 </div>
}



function DisciplinePage({students,settings,notify,classId}){
 const today=new Date().toISOString().slice(0,10);
 const blank=()=>({student_id:students[0]?.id||'',event_date:today,type:'Pelanggaran',category:'Kedisiplinan',severity:'Ringan',description:'',action_taken:'',status:'Belum ditindaklanjuti',follow_up_date:''});
 const [records,setRecords]=useState([]),[busy,setBusy]=useState(false),[modal,setModal]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState(blank());
 const [studentFilter,setStudentFilter]=useState(''),[typeFilter,setTypeFilter]=useState('Semua'),[severityFilter,setSeverityFilter]=useState('Semua'),[statusFilter,setStatusFilter]=useState('Semua'),[from,setFrom]=useState(`${new Date().getFullYear()}-01-01`),[to,setTo]=useState(today);
 async function load(){setBusy(true);const {data,error}=await supabase.from('discipline').select('*').gte('event_date',from).lte('event_date',to).order('event_date',{ascending:false});if(error)notify(`Gagal memuat data: ${error.message}`);else setRecords(data||[]);setBusy(false)}
 useEffect(()=>{load()},[from,to]);
 const filtered=records.filter(r=>(!studentFilter||r.student_id===studentFilter)&&(typeFilter==='Semua'||r.type===typeFilter)&&(severityFilter==='Semua'||(r.severity||'Ringan')===severityFilter)&&(statusFilter==='Semua'||(r.status||'Belum ditindaklanjuti')===statusFilter));
 const counts={pelanggaran:filtered.filter(r=>r.type==='Pelanggaran').length,pembinaan:filtered.filter(r=>r.type==='Pembinaan').length,berat:filtered.filter(r=>r.severity==='Berat').length,open:filtered.filter(r=>r.type==='Pelanggaran'&&(r.status||'Belum ditindaklanjuti')!=='Selesai').length};
 const perStudent=students.map(st=>{const own=filtered.filter(r=>r.student_id===st.id);return {...st,total:own.filter(r=>r.type==='Pelanggaran').length,pembinaan:own.filter(r=>r.type==='Pembinaan').length,terbuka:own.filter(r=>r.type==='Pelanggaran'&&(r.status||'Belum ditindaklanjuti')!=='Selesai').length}}).filter(st=>st.total||st.pembinaan);
 function openNew(){setEditing(null);setForm(blank());setModal(true)}
 async function save(e){e.preventDefault();const payload={...form,follow_up_date:form.follow_up_date||null,class_id:classId};setBusy(true);const result=editing?await supabase.from('discipline').update(payload).eq('id',editing.id):await supabase.from('discipline').insert(payload);setBusy(false);if(result.error){notify(`Gagal menyimpan: ${result.error.message}. Pastikan SQL pembaruan sudah dijalankan.`);return}setModal(false);notify('Catatan pelanggaran/pembinaan tersimpan.');load()}
 async function remove(id){if(!confirm('Hapus catatan ini?'))return;const {error}=await supabase.from('discipline').delete().eq('id',id);if(error)notify(error.message);else{notify('Catatan dihapus.');load()}}
 function exportX(){const data=filtered.map(r=>({Tanggal:r.event_date,Siswa:students.find(s=>s.id===r.student_id)?.name||'',Jenis:r.type,Kategori:r.category||'',Tingkat:r.severity||'',Uraian:r.description||'',Tindak_Lanjut:r.action_taken||'',Status:r.status||'Belum ditindaklanjuti',Tanggal_Tindak_Lanjut:r.follow_up_date||''}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data),'Pelanggaran Pembinaan');XLSX.writeFile(wb,'rekap-pelanggaran-pembinaan.xlsx')}
function exportP(){
  const d=new jsPDF({orientation:'landscape'});
  d.text(`${settings.school_name||'Sekolah'} - Rekap Pelanggaran & Pembinaan`,14,14);
  d.text(`Periode ${from} s.d. ${to}`,14,21);
  autoTable(d,{
    startY:27,
    head:[['Tanggal','Siswa','Jenis','Kategori','Tingkat','Uraian','Tindak lanjut']],
    body:filtered.map(r=>[
      r.event_date,
      students.find(s=>s.id===r.student_id)?.name||'',
      r.type,
      r.category||'',
      r.severity||'',
      r.description||'',
      r.action_taken||''
    ])
  });
  d.save('rekap-pelanggaran-pembinaan.pdf');
} return <div className="attendance-page"><section className="panel"><div className="panel-title"><h3>Rekap Pelanggaran & Pembinaan</h3><div className="toolbar-actions"><button className="secondary" onClick={exportX}><FileSpreadsheet size={16}/> Excel</button><button className="secondary" onClick={exportP}><FileText size={16}/> PDF</button><button className="primary" onClick={openNew}><Plus size={16}/> Catat kejadian</button></div></div>
 <div className="form-grid"><label>Dari tanggal<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Sampai tanggal<input type="date" min={from} value={to} onChange={e=>setTo(e.target.value)}/></label><label>Filter siswa<select value={studentFilter} onChange={e=>setStudentFilter(e.target.value)}><option value="">Semua siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} ({s.nis||'tanpa NIS'})</option>)}</select></label><label>Jenis<select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option>Semua</option><option>Pelanggaran</option><option>Pembinaan</option></select></label><label>Tingkat<select value={severityFilter} onChange={e=>setSeverityFilter(e.target.value)}><option>Semua</option><option>Ringan</option><option>Sedang</option><option>Berat</option></select></label><label>Status tindak lanjut<select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>Semua</option><option>Belum ditindaklanjuti</option><option>Dalam proses</option><option>Selesai</option></select></label></div>
 <div
  className="stat-grid"
  style={{
    display:'grid',
    gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',
    gap:'16px'
  }}
>
  <div className="stat-card" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'12px'}}>
    <span>Pelanggaran</span>
    <strong>{counts.pelanggaran}</strong>
  </div>

  <div className="stat-card" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'12px'}}>
    <span>Pembinaan</span>
    <strong>{counts.pembinaan}</strong>
  </div>

  <div className="stat-card" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'12px'}}>
    <span>Pelanggaran berat</span>
    <strong>{counts.berat}</strong>
  </div>

  <div className="stat-card" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'12px'}}>
    <span>Belum selesai</span>
    <strong>{counts.open}</strong>
  </div>
</div>
 {busy?<p>Memuat data...</p>:<div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Siswa</th><th>Jenis</th><th>Kategori</th><th>Tingkat</th><th>Uraian</th><th>Tindak lanjut</th><th>Tgl tindak lanjut</th><th>Aksi</th></tr></thead><tbody>{filtered.map(r=><tr key={r.id}><td>{r.event_date||'—'}</td><td>{students.find(s=>s.id===r.student_id)?.name||'Siswa tidak ditemukan'}</td><td>{r.type}</td><td>{r.category||'—'}</td><td>{r.severity||'—'}</td><td>{r.description||'—'}</td><td>{r.action_taken||'—'}</td><td>{r.follow_up_date||'—'}</td><td><div className="row-actions"><button className="icon-btn" title="Edit" onClick={()=>{setEditing(r);setForm({...blank(),...r});setModal(true)}}><Pencil size={16}/></button><button className="icon-btn danger" title="Hapus" onClick={()=>remove(r.id)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{!filtered.length&&<div className="empty">Belum ada catatan pada periode dan filter ini.</div>}</div>}</section>
 <section className="panel"><h3>Rekap per Siswa</h3><div className="table-wrap"><table><thead><tr><th>NIS</th><th>Nama siswa</th><th>Jumlah pelanggaran</th><th>Pembinaan</th><th>Belum selesai</th></tr></thead><tbody>{perStudent.map(s=><tr key={s.id}><td>{s.nis||'—'}</td><td>{s.name}</td><td>{s.total}</td><td>{s.pembinaan}</td><td>{s.terbuka}</td></tr>)}</tbody></table>{!perStudent.length&&<div className="empty">Belum ada riwayat untuk filter ini.</div>}</div></section>
 {modal&&<div className="overlay" onClick={()=>setModal(false)}><form className="modal" onSubmit={save} onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{editing?'Edit':'Catat'} Pelanggaran / Pembinaan</h3><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><div className="form-grid"><label>Siswa<select required value={form.student_id||''} onChange={e=>setForm({...form,student_id:e.target.value})}><option value="">Pilih siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} ({s.nis||'tanpa NIS'})</option>)}</select></label><label>Tanggal<input required type="date" value={form.event_date||''} onChange={e=>setForm({...form,event_date:e.target.value})}/></label><label>Jenis<select value={form.type||'Pelanggaran'} onChange={e=>setForm({...form,type:e.target.value})}><option>Pelanggaran</option><option>Pembinaan</option></select></label><label>Kategori<select value={form.category||'Kedisiplinan'} onChange={e=>setForm({...form,category:e.target.value})}>{['Kedisiplinan','Kehadiran','Akademik','Etika dan Sikap','Kerapian','Lainnya'].map(x=><option>{x}</option>)}</select></label><label>Tingkat<select value={form.severity||'Ringan'} onChange={e=>setForm({...form,severity:e.target.value})}><option>Ringan</option><option>Sedang</option><option>Berat</option></select></label><label>Status tindak lanjut<select value={form.status||'Belum ditindaklanjuti'} onChange={e=>setForm({...form,status:e.target.value})}><option>Belum ditindaklanjuti</option><option>Dalam proses</option><option>Selesai</option></select></label><label>Tanggal tindak lanjut<input type="date" value={form.follow_up_date||''} onChange={e=>setForm({...form,follow_up_date:e.target.value})}/></label><label>Uraian kejadian / pembinaan<textarea required value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></label><label>Tindak lanjut<textarea value={form.action_taken||''} onChange={e=>setForm({...form,action_taken:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Batal</button><button className="primary" disabled={busy}>Simpan catatan</button></div></form></div>}
 </div>
}

function DevelopmentPage({students,settings,notify,classId}){
 const today=new Date();
 const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const [selected,setSelected]=useState(students[0]?.id||'');
 const [from,setFrom]=useState(`${today.getFullYear()}-01-01`);
 const [to,setTo]=useState(localDate(today));
 const [data,setData]=useState({attendance:[],discipline:[],achievements:[],grades:[],notes:[]});
 const [loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[draft,setDraft]=useState('');
 const student=students.find(s=>s.id===selected);
 useEffect(()=>{if(!selected&&students.length)setSelected(students[0].id)},[students,selected]);
 useEffect(()=>{if(!selected){setData({attendance:[],discipline:[],achievements:[],grades:[],notes:[]});setDraft('');return}
  let active=true;setLoading(true);setDraft('');
  Promise.all([
   supabase.from('attendance').select('*').eq('student_id',selected).gte('attendance_date',from).lte('attendance_date',to).order('attendance_date',{ascending:false}),
   supabase.from('discipline').select('*').eq('student_id',selected).gte('event_date',from).lte('event_date',to).order('event_date',{ascending:false}),
   supabase.from('achievements').select('*').eq('student_id',selected).gte('event_date',from).lte('event_date',to).order('event_date',{ascending:false}),
   supabase.from('grades').select('*').eq('student_id',selected),
   supabase.from('student_notes').select('*').eq('student_id',selected).gte('note_date',from).lte('note_date',to).order('note_date',{ascending:false})
  ]).then(results=>{if(!active)return;const names=['attendance','discipline','achievements','grades','notes'];const next={};for(let i=0;i<results.length;i++){const {data,error}=results[i];if(error){notify(`Gagal memuat ${names[i]}: ${error.message}`);next[names[i]]=[]}else next[names[i]]=data||[]}setData(next);setLoading(false)});
  return()=>{active=false}
 },[selected,from,to]);
 const attendanceCounts=['Hadir','Sakit','Izin','Alpa'].map(status=>({status,count:data.attendance.filter(r=>r.status===status).length}));
 const scores=data.grades.map(g=>Number(g.score)).filter(Number.isFinite);
 const average=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
 function generate(){if(!student)return;const lines=[];lines.push(`Catatan perkembangan ${student.name} untuk periode ${from} sampai ${to}.`);
  if(data.attendance.length){lines.push(`Kehadiran tercatat ${data.attendance.length} kali: ${attendanceCounts.map(x=>`${x.status} ${x.count} kali`).join(', ')}.`)}else lines.push('Belum terdapat data absensi pada periode ini.');
  if(scores.length){lines.push(`Data nilai tersimpan tersedia untuk ${scores.length} mata pelajaran. Rata-rata nilai yang tercatat ${average.toFixed(2)}. Tabel nilai tidak memiliki kolom tanggal, sehingga data nilai dirangkum dari seluruh entri siswa dan tidak dibatasi periode tanggal di atas.`);data.grades.forEach(g=>lines.push(`- ${g.subject}: ${g.score}${g.notes?` (${g.notes})`:''}.`))}else lines.push('Belum terdapat data nilai yang dapat dirangkum.');
  const violations=data.discipline.filter(x=>x.type==='Pelanggaran'),guidance=data.discipline.filter(x=>x.type==='Pembinaan');
  if(data.discipline.length){lines.push(`Catatan pembinaan dan kedisiplinan: ${violations.length} pelanggaran dan ${guidance.length} pembinaan.`);data.discipline.forEach(x=>lines.push(`- ${x.event_date||'Tanggal tidak dicantumkan'}: ${x.type||'Catatan'} — ${x.description||'Tanpa uraian'}${x.action_taken?`; tindak lanjut: ${x.action_taken}`:''}.`))}else lines.push('Belum terdapat catatan pelanggaran atau pembinaan pada periode ini.');
  if(data.achievements.length){lines.push(`Prestasi yang tercatat: ${data.achievements.length}.`);data.achievements.forEach(x=>lines.push(`- ${x.event_date||'Tanggal tidak dicantumkan'}: ${x.achievement||'Prestasi'} (${x.category||'Kategori tidak dicantumkan'}, tingkat ${x.level||'tidak dicantumkan'}).`))}else lines.push('Belum terdapat data prestasi pada periode ini.');
  if(data.notes.length){lines.push(`Catatan perkembangan sebelumnya dalam periode ini: ${data.notes.length}.`);data.notes.forEach(x=>lines.push(`- ${x.note_date||'Tanggal tidak dicantumkan'} [${x.category||'Umum'}]: ${x.note||''}`))}
  lines.push('Ringkasan ini disusun otomatis dari data yang tersimpan. Wali kelas perlu meninjau dan menyesuaikan sebelum digunakan sebagai laporan resmi.');setDraft(lines.join('\n'));
 }
 async function save(){if(!student||!draft.trim())return;setSaving(true);const {error}=await supabase.from('student_notes').insert({student_id:selected,note_date:localDate(new Date()),category:'Ringkasan Otomatis',note:draft.trim(),class_id:classId});setSaving(false);if(error){notify(`Gagal menyimpan catatan: ${error.message}`);return}notify('Catatan perkembangan berhasil disimpan.');setData(d=>({...d,notes:[{note_date:localDate(new Date()),category:'Ringkasan Otomatis',note:draft.trim()},...d.notes]}));}
 return <div className="development-page">
  <section className="panel"><h3>Catatan Perkembangan Otomatis per Siswa</h3><p className="muted">Pilih siswa dan periode. Sistem menyusun draf berdasarkan absensi, nilai, pelanggaran/pembinaan, prestasi, dan catatan yang sudah tersimpan. Data yang tidak tersedia akan disebutkan apa adanya.</p>
   <div className="form-grid"><label>Pilih siswa<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Pilih siswa...</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} {s.nis?`(${s.nis})`:''}</option>)}</select></label><label>Dari tanggal<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Sampai tanggal<input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label></div>
   {student&&<div className="student-summary"><b>{student.name}</b><span>NIS: {student.nis||'—'} · NISN: {student.nisn||'—'}</span><span>Kelas {settings.class_name} · {settings.school_year}</span></div>}
   {student&&<><div className="stat-grid">{attendanceCounts.map(x=><div className="stat-card" key={x.status}><div className="stat-icon"><BookOpen size={18}/></div><span>{x.status}</span><strong>{x.count}</strong></div>)}<div className="stat-card"><div className="stat-icon"><GraduationCap size={18}/></div><span>Rata-rata nilai</span><strong>{average===null?'—':average.toFixed(1)}</strong></div></div>
   <div className="toolbar"><span className="muted">{loading?'Memuat data siswa...':`Sumber data: ${data.attendance.length} absensi · ${data.grades.length} nilai · ${data.discipline.length} catatan pembinaan · ${data.achievements.length} prestasi`}</span><button className="primary" disabled={loading||!selected||to<from} onClick={generate}><RefreshCw size={16}/> Buat catatan otomatis</button></div>
   <label className="draft-label">Draf catatan (dapat diedit sebelum disimpan)<textarea className="development-draft" rows={14} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Klik Buat catatan otomatis untuk menyusun draf berdasarkan data siswa."/></label>
   <div className="modal-actions"><button className="secondary" onClick={()=>setDraft('')} disabled={!draft}>Kosongkan draf</button><button className="primary" onClick={save} disabled={!draft.trim()||saving}>{saving?'Menyimpan...':'Simpan sebagai catatan siswa'}</button></div></>}
   {!students.length&&<div className="empty">Belum ada data siswa. Tambahkan siswa terlebih dahulu.</div>}
  </section>
  {student&&<section className="panel"><h3>Riwayat Catatan Perkembangan</h3>{loading?<p>Memuat riwayat...</p>:data.notes.length?<div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Kategori</th><th>Catatan</th></tr></thead><tbody>{data.notes.map((n,i)=><tr key={n.id||i}><td>{n.note_date||'—'}</td><td>{n.category||'—'}</td><td style={{whiteSpace:'pre-wrap',minWidth:280}}>{n.note}</td></tr>)}</tbody></table></div>:<div className="empty">Belum ada catatan perkembangan pada periode ini.</div>}</section>}
 </div>
}

function AchievementsPage({students,settings,notify,classId}){
 const today=new Date();const localToday=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
 const blank=()=>({student_id:students[0]?.id||'',event_date:localToday,achievement:'',level:'Sekolah',category:'Akademik',organizer:'',description:'',photo_path:'',certificate_path:''});
 const [records,setRecords]=useState([]),[form,setForm]=useState(blank()),[editing,setEditing]=useState(null),[modal,setModal]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [filterStudent,setFilterStudent]=useState(''),[filterLevel,setFilterLevel]=useState(''),[filterCategory,setFilterCategory]=useState(''),[query,setQuery]=useState('');
 const [photoFile,setPhotoFile]=useState(null),[certificateFile,setCertificateFile]=useState(null),[signed,setSigned]=useState({});
 const bucket='achievement-documents';
 async function load(){setLoading(true);const {data,error}=await supabase.from('achievements').select('*').order('event_date',{ascending:false});if(error){notify(`Gagal memuat prestasi: ${error.message}`);setRecords([]);setLoading(false);return}const rows=data||[];setRecords(rows);const paths=[...new Set(rows.flatMap(r=>[r.photo_path,r.certificate_path]).filter(Boolean))];if(paths.length){const result=await supabase.storage.from(bucket).createSignedUrls(paths,3600);const map={};(result.data||[]).forEach(x=>{if(x.path&&x.signedUrl)map[x.path]=x.signedUrl});setSigned(map)}else setSigned({});setLoading(false)}

 useEffect(()=>{load()},[]);
 const filtered=records.filter(r=>(!filterStudent||r.student_id===filterStudent)&&(!filterLevel||r.level===filterLevel)&&(!filterCategory||r.category===filterCategory)&&(`${r.achievement||''} ${r.organizer||''} ${r.description||''}`).toLowerCase().includes(query.toLowerCase()));
 const perStudent=students.map(s=>({...s,count:filtered.filter(r=>r.student_id===s.id).length})).filter(s=>s.count>0).sort((a,b)=>b.count-a.count);
 const counts={total:filtered.length,school:filtered.filter(r=>r.level==='Sekolah').length,regional:filtered.filter(r=>['Kecamatan','Kabupaten/Kota','Provinsi'].includes(r.level)).length,national:filtered.filter(r=>['Nasional','Internasional'].includes(r.level)).length};
 function openNew(){setEditing(null);setForm(blank());setPhotoFile(null);setCertificateFile(null);setModal(true)}
 function openEdit(r){setEditing(r);setForm({...blank(),...r});setPhotoFile(null);setCertificateFile(null);setModal(true)}
 async function uploadFile(file,kind,studentId){if(!file)return null;const ext=(file.name.split('.').pop()||'bin').toLowerCase();const path=`${studentId}/${kind}-${crypto.randomUUID()}.${ext}`;const {error}=await supabase.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type||undefined});if(error)throw error;return path}
 async function save(e){e.preventDefault();if(!form.student_id||!form.achievement.trim()){notify('Pilih siswa dan isi nama prestasi.');return}setBusy(true);try{let photo_path=form.photo_path||null,certificate_path=form.certificate_path||null;if(photoFile&&(photoFile.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(photoFile.type)))throw Error('Foto harus JPG/PNG/WebP dan maksimal 5 MB.');if(certificateFile&&(certificateFile.size>10*1024*1024||!['application/pdf','image/jpeg','image/png','image/webp'].includes(certificateFile.type)))throw Error('Sertifikat harus PDF/JPG/PNG/WebP dan maksimal 10 MB.');if(photoFile)photo_path=await uploadFile(photoFile,'foto',form.student_id);if(certificateFile)certificate_path=await uploadFile(certificateFile,'sertifikat',form.student_id);const payload={class_id:classId,student_id:form.student_id,event_date:form.event_date||null,achievement:form.achievement.trim(),level:form.level,category:form.category,organizer:form.organizer||null,description:form.description||null,photo_path,certificate_path};const result=editing?await supabase.from('achievements').update(payload).eq('id',editing.id):await supabase.from('achievements').insert(payload);if(result.error)throw result.error;setModal(false);setEditing(null);setPhotoFile(null);setCertificateFile(null);await load();notify('Prestasi berhasil disimpan.')}catch(err){notify(`Gagal menyimpan prestasi: ${err.message}`)}finally{setBusy(false)}}
 async function remove(r){if(!confirm('Hapus catatan prestasi ini? File dokumentasi terkait juga akan dihapus.'))return;const paths=[r.photo_path,r.certificate_path].filter(Boolean);if(paths.length){const {error}=await supabase.storage.from(bucket).remove(paths);if(error){notify(`File tidak terhapus: ${error.message}`);return}}const {error}=await supabase.from('achievements').delete().eq('id',r.id);if(error)notify(error.message);else{await load();notify('Catatan prestasi dihapus.')}}
 function exportX(){const data=filtered.map(r=>({Tanggal:r.event_date||'',Siswa:students.find(s=>s.id===r.student_id)?.name||'',Prestasi:r.achievement||'',Kategori:r.category||'',Tingkat:r.level||'',Penyelenggara:r.organizer||'',Keterangan:r.description||'',Foto:r.photo_path?'Tersedia':'',Sertifikat:r.certificate_path?'Tersedia':''}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data),'Prestasi');XLSX.writeFile(wb,'rekap-prestasi-siswa.xlsx')}
 function exportP(){const d=new jsPDF({orientation:'landscape'});d.text(`${settings.school_name||'Sekolah'} - Rekap Prestasi Siswa`,14,14);autoTable(d,{startY:21,head:[['Tanggal','Siswa','Prestasi','Kategori','Tingkat','Penyelenggara']],body:filtered.map(r=>[r.event_date||'',students.find(s=>s.id===r.student_id)?.name||'',r.achievement||'',r.category||'',r.level||'',r.organizer||''])});d.save('rekap-prestasi-siswa.pdf')}
 return <div className="attendance-page"><section className="panel"><div className="panel-title"><h3>Dokumentasi Prestasi Siswa</h3><div className="toolbar-actions"><button className="secondary" onClick={exportX}><FileSpreadsheet size={16}/> Excel</button><button className="secondary" onClick={exportP}><FileText size={16}/> PDF</button><button className="primary" onClick={openNew}><Plus size={16}/> Catat prestasi</button></div></div>
 <div className="form-grid"><label>Cari prestasi<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nama prestasi atau penyelenggara"/></label><label>Filter siswa<select value={filterStudent} onChange={e=>setFilterStudent(e.target.value)}><option value="">Semua siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Tingkat prestasi<select value={filterLevel} onChange={e=>setFilterLevel(e.target.value)}><option value="">Semua tingkat</option>{['Sekolah','Kecamatan','Kabupaten/Kota','Provinsi','Nasional','Internasional'].map(v=><option key={v}>{v}</option>)}</select></label><label>Kategori<select value={filterCategory} onChange={e=>setFilterCategory(e.target.value)}><option value="">Semua kategori</option><option>Akademik</option><option>Nonakademik</option></select></label></div>
 <div className="stat-grid"><div className="stat-card"><span>Total prestasi</span><strong>{counts.total}</strong></div><div className="stat-card"><span>Tingkat sekolah</span><strong>{counts.school}</strong></div><div className="stat-card"><span>Kecamatan s.d. provinsi</span><strong>{counts.regional}</strong></div><div className="stat-card"><span>Nasional / internasional</span><strong>{counts.national}</strong></div></div>
 {loading?<p>Memuat data prestasi...</p>:<div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Siswa</th><th>Prestasi</th><th>Kategori</th><th>Tingkat</th><th>Penyelenggara</th><th>Dokumentasi</th><th>Sertifikat</th><th>Aksi</th></tr></thead><tbody>{filtered.map(r=><tr key={r.id}><td>{r.event_date||'—'}</td><td>{students.find(s=>s.id===r.student_id)?.name||'—'}</td><td>{r.achievement}</td><td>{r.category||'—'}</td><td>{r.level||'—'}</td><td>{r.organizer||'—'}</td><td>{r.photo_path&&signed[r.photo_path]?<a href={signed[r.photo_path]} target="_blank" rel="noreferrer">Lihat foto</a>:'—'}</td><td>{r.certificate_path&&signed[r.certificate_path]?<a href={signed[r.certificate_path]} target="_blank" rel="noreferrer">Lihat sertifikat</a>:'—'}</td><td><div className="row-actions"><button className="icon-btn" title="Edit" onClick={()=>openEdit(r)}><Pencil size={16}/></button><button className="icon-btn danger" title="Hapus" onClick={()=>remove(r)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{!filtered.length&&<div className="empty">Belum ada data prestasi sesuai filter.</div>}</div>}</section>
 <section className="panel"><h3>Riwayat Prestasi per Siswa</h3><div className="table-wrap"><table><thead><tr><th>NIS</th><th>Nama siswa</th><th>Jumlah prestasi</th></tr></thead><tbody>{perStudent.map(s=><tr key={s.id}><td>{s.nis||'—'}</td><td>{s.name}</td><td>{s.count}</td></tr>)}</tbody></table>{!perStudent.length&&<div className="empty">Belum ada riwayat prestasi.</div>}</div></section>
 {modal&&<div className="overlay" onClick={()=>!busy&&setModal(false)}><form className="modal" onSubmit={save} onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{editing?'Edit':'Catat'} Prestasi Siswa</h3><button type="button" className="icon-btn" onClick={()=>!busy&&setModal(false)}><X/></button></div><div className="form-grid"><label>Siswa<select required value={form.student_id} onChange={e=>setForm({...form,student_id:e.target.value})}><option value="">Pilih siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} ({s.nis||'tanpa NIS'})</option>)}</select></label><label>Tanggal<input required type="date" value={form.event_date||''} onChange={e=>setForm({...form,event_date:e.target.value})}/></label><label>Nama prestasi<input required value={form.achievement||''} onChange={e=>setForm({...form,achievement:e.target.value})} placeholder="Contoh: Juara 1 lomba pidato"/></label><label>Tingkat<select value={form.level||'Sekolah'} onChange={e=>setForm({...form,level:e.target.value})}>{['Sekolah','Kecamatan','Kabupaten/Kota','Provinsi','Nasional','Internasional'].map(v=><option key={v}>{v}</option>)}</select></label><label>Kategori<select value={form.category||'Akademik'} onChange={e=>setForm({...form,category:e.target.value})}><option>Akademik</option><option>Nonakademik</option></select></label><label>Penyelenggara<input value={form.organizer||''} onChange={e=>setForm({...form,organizer:e.target.value})} placeholder="Nama penyelenggara (opsional)"/></label><label className="span-2">Keterangan<textarea value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Uraian atau keterangan prestasi"/></label><label>Foto dokumentasi<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setPhotoFile(e.target.files?.[0]||null)}/><small className="muted">JPG, PNG, WebP · maksimal 5 MB {form.photo_path?'· Foto lama tersimpan':''}</small></label><label>File sertifikat<input type="file" accept=".pdf,image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setCertificateFile(e.target.files?.[0]||null)}/><small className="muted">PDF, JPG, PNG, WebP · maksimal 10 MB {form.certificate_path?'· Sertifikat lama tersimpan':''}</small></label></div><div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setModal(false)}>Batal</button><button className="primary" disabled={busy}>{busy?'Menyimpan...':'Simpan prestasi'}</button></div></form></div>}
 </div>
}

function GradesPage({students,settings,notify,classId}){
 const [records,setRecords]=useState([]),[busy,setBusy]=useState(false),[modal,setModal]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState({student_id:'',subject:'',semester:settings.semester||'Ganjil',score:'',notes:''});
const [subjects,setSubjects]=useState([]); 
const [matrixValues,setMatrixValues]=useState({});
const [matrixSemester,setMatrixSemester]=useState(settings.semester||'Ganjil');
 const [studentFilter,setStudentFilter]=useState(''),[semesterFilter,setSemesterFilter]=useState('Semua'),[subjectFilter,setSubjectFilter]=useState(''),[importOpen,setImportOpen]=useState(false),[importRows,setImportRows]=useState([]),[importIssues,setImportIssues]=useState([]),[importName,setImportName]=useState(''),[importBusy,setImportBusy]=useState(false);
 async function load(){setBusy(true);const {data,error}=await supabase.from('grades').select('*').order('created_at',{ascending:false});if(error)notify(`Gagal memuat nilai: ${error.message}`);else setRecords(data||[]);setBusy(false)}
async function loadSubjects(){
  const {data,error}=await supabase
    .from('subjects')
    .select('id,name')
    .eq('is_active',true)
    .order('name');

  if(error){
    notify('Gagal memuat mata pelajaran: '+error.message);
  }else{
    setSubjects(data||[]);
  }
} 
 useEffect(()=>{
  load();
  loadSubjects();
},[]);
 const filtered=records.filter(r=>(!studentFilter||r.student_id===studentFilter)&&(semesterFilter==='Semua'||(r.semester||'')===semesterFilter)&&(!subjectFilter||String(r.subject||'').toLowerCase().includes(subjectFilter.toLowerCase())));
 const scores=filtered.map(r=>Number(r.score)).filter(Number.isFinite),average=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:0;
const matrixSubjects=subjects.filter(s=>
  !subjectFilter||
  s.name.toLowerCase().includes(subjectFilter.toLowerCase())
);

const matrixStudents=students.filter(s=>
  s.is_active!==false&&
  (!studentFilter||s.id===studentFilter)
);

function getMatrixScore(studentId,subjectName){
  const found=filtered.find(r=>
    r.student_id===studentId&&
    r.subject===subjectName
  );
  return found?found.score:'—';
} 
 function openNew(){
  setEditing(null);
  setMatrixValues({});
  setMatrixSemester(settings.semester||'Ganjil');
  setModal(true);
}
 function openEdit(r){setEditing(r);setForm({...r,score:String(r.score??'')});setModal(true)}
 async function save(e){e.preventDefault();const score=Number(form.score);if(!form.student_id||!form.subject.trim()||!Number.isFinite(score)||score<0||score>100){notify('Pilih siswa, isi mata pelajaran, dan masukkan nilai 0 sampai 100.');return}setBusy(true);const payload={class_id:classId,student_id:form.student_id,subject:form.subject.trim(),semester:form.semester||null,score,notes:form.notes||null};const result=editing?await supabase.from('grades').update(payload).eq('id',editing.id):await supabase.from('grades').insert(payload);setBusy(false);if(result.error){notify(`Gagal menyimpan nilai: ${result.error.message}`);return}setModal(false);notify('Nilai berhasil disimpan.');load()}
async function saveMatrix(){
  const entries=[];

  for(const student of students.filter(s=>s.is_active!==false)){
    for(const subject of subjects){
      const key=`${student.id}_${subject.id}`;
      const value=matrixValues[key];

      if(value===undefined||value==='') continue;

      const score=Number(value);

      if(!Number.isFinite(score)||score<0||score>100){
        notify(`Nilai ${student.name} untuk ${subject.name} harus 0 sampai 100.`);
        return;
      }

      entries.push({
        class_id:classId,
        student_id:student.id,
        subject:subject.name,
        semester:matrixSemester,
        score,
        notes:null
      });
    }
  }

  if(!entries.length){
    notify('Belum ada nilai yang diisi.');
    return;
  }

  setBusy(true);

  const results=await Promise.all(entries.map(async payload=>{
    const existing=records.find(r=>
      r.student_id===payload.student_id&&
      r.subject===payload.subject&&
      r.semester===payload.semester
    );

    if(existing){
      return await supabase
        .from('grades')
        .update(payload)
        .eq('id',existing.id);
    }

    return await supabase.from('grades').insert(payload);
  }));

  setBusy(false);

  const failed=results.find(r=>r.error);

  if(failed){
    notify('Sebagian nilai gagal disimpan: '+failed.error.message);
    load();
    return;
  }

  setModal(false);
  setMatrixValues({});
  notify(`${entries.length} nilai berhasil disimpan.`);
  load();
} 
 async function remove(r){if(!confirm(`Hapus nilai ${r.subject} milik ${students.find(s=>s.id===r.student_id)?.name||'siswa'}?`))return;const {error}=await supabase.from('grades').delete().eq('id',r.id);if(error)notify(`Gagal menghapus: ${error.message}`);else{notify('Nilai dihapus.');load()}}
function template(){
  const semester=settings.semester||'Ganjil';

  const headers=[
    'NIS',
    'Nama Siswa',
    'Semester',
    ...subjects.map(s=>s.name)
  ];

  const rows=students
    .filter(s=>s.is_active!==false)
    .map(student=>{
      const values=subjects.map(subject=>{
        const existing=records.find(r=>
          r.student_id===student.id&&
          r.subject===subject.name&&
          r.semester===semester
        );

        return existing?existing.score:'';
      });

      return [
        student.nis||'',
        student.name,
        semester,
        ...values
      ];
    });

  const ws=XLSX.utils.aoa_to_sheet([
    headers,
    ...rows
  ]);

  ws['!cols']=[
    {wch:16},
    {wch:28},
    {wch:16},
    ...subjects.map(()=>({wch:18}))
  ];

  const wb=XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    ws,
    'Import Nilai'
  );

  XLSX.writeFile(
    wb,
    'template-import-nilai-matriks.xlsx'
  );
}
async function readExcel(file){
  setImportName(file.name);
  setImportRows([]);
  setImportIssues([]);

  try{
    if(!subjects.length){
      notify('Belum ada mata pelajaran aktif di Master Mata Pelajaran.');
      return;
    }

    const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});
    const ws=wb.Sheets[wb.SheetNames[0]];
    const raw=XLSX.utils.sheet_to_json(ws,{defval:'',raw:true});

    if(!raw.length){
      notify('File Excel tidak berisi baris data.');
      return;
    }

    const normalize=value=>String(value).trim().toLowerCase();
    const headers=Object.keys(raw[0]);

    const subjectColumns=subjects.map(subject=>({
      subject:subject.name,
      column:headers.find(h=>normalize(h)===normalize(subject.name))
    }));

    const issues=[];
    const missing=subjectColumns.filter(x=>!x.column);

    missing.forEach(x=>{
      issues.push(`Kolom mata pelajaran "${x.subject}" tidak ditemukan di Excel.`);
    });

    const rows=[];

    raw.forEach((r,i)=>{
      const get=(...aliases)=>{
        const key=Object.keys(r).find(x=>
          aliases.includes(normalize(x))
        );
        return key===undefined?'':r[key];
      };

      const nis=String(get('nis')||'').trim();
      const name=String(get('nama siswa','nama','name')||'').trim();
      const semester=String(get('semester')||'').trim();

      const filled=subjectColumns.filter(x=>
        x.column&&String(r[x.column]??'').trim()!==''
      );

      if(!filled.length) return;

      const matches=students.filter(s=>
        s.is_active!==false&&(
          (nis&&String(s.nis||'').trim()===nis)||
          (!nis&&name&&s.name.trim().toLowerCase()===name.toLowerCase())
        )
      );

      const student=matches.length===1?matches[0]:null;

      if(!student){
        issues.push(
          `Baris ${i+2}: ${matches.length>1?'Siswa cocok dengan lebih dari satu data.':'Siswa tidak ditemukan. Periksa NIS atau Nama Siswa.'}`
        );
      }

      if(!['Ganjil','Genap'].includes(semester)){
        issues.push(`Baris ${i+2}: Semester harus Ganjil atau Genap.`);
      }

      filled.forEach(x=>{
        const score=Number(r[x.column]);

        if(!Number.isFinite(score)||score<0||score>100){
          issues.push(
            `Baris ${i+2}: Nilai ${x.subject} harus berupa angka 0 sampai 100.`
          );
          return;
        }

        rows.push({
          __row:i+2,
          student_id:student?.id||'',
          nis,
          name:student?.name||name,
          subject:x.subject,
          semester,
          score,
          notes:''
        });
      });
    });

    setImportRows(rows);
    setImportIssues(issues);

    if(!rows.length){
      notify('Tidak ada nilai yang dapat dibaca. Periksa isi file Excel.');
    }
  }catch(e){
    notify(`Gagal membaca Excel: ${e.message}`);
  }
}
async function importExcel(){
  if(!importRows.length||importIssues.length) return;

  setImportBusy(true);

  try{
    let total=0;

    for(let i=0;i<importRows.length;i+=50){
      const batch=importRows.slice(i,i+50);

      const results=await Promise.all(batch.map(async r=>{
        const payload={
          class_id:classId,
          student_id:r.student_id,
          subject:r.subject,
          semester:r.semester,
          score:r.score,
          notes:null
        };

        const existing=records.find(x=>
          x.student_id===r.student_id&&
          x.subject===r.subject&&
          x.semester===r.semester
        );

        if(existing){
          return await supabase
            .from('grades')
            .update(payload)
            .eq('id',existing.id);
        }

        return await supabase
          .from('grades')
          .insert(payload);
      }));

      const failed=results.find(r=>r.error);

      if(failed) throw failed.error;

      total+=batch.length;
    }

    setImportOpen(false);
    setImportRows([]);
    setImportIssues([]);
    setImportName('');

    await load();

    notify(`${total} nilai berhasil diimpor.`);
  }catch(e){
    notify(`Import nilai gagal: ${e.message}`);
  }finally{
    setImportBusy(false);
  }
} function exportX(){const data=filtered.map(r=>({NIS:students.find(s=>s.id===r.student_id)?.nis||'',Nama_Siswa:students.find(s=>s.id===r.student_id)?.name||'',Mata_Pelajaran:r.subject,Semester:r.semester||'',Nilai:r.score,Keterangan:r.notes||''}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data),'Rekap Nilai');XLSX.writeFile(wb,'rekap-nilai-siswa.xlsx')}
 function exportP(){const d=new jsPDF({orientation:'landscape'});d.text(`${settings.school_name||'Sekolah'} - Rekap Nilai Siswa`,14,14);d.text(`Semester: ${semesterFilter} | Jumlah data: ${filtered.length} | Rata-rata: ${average.toFixed(2)}`,14,21);autoTable(d,{startY:27,head:[['NIS','Nama Siswa','Mata Pelajaran','Semester','Nilai','Keterangan']],body:filtered.map(r=>[students.find(s=>s.id===r.student_id)?.nis||'',students.find(s=>s.id===r.student_id)?.name||'',r.subject,r.semester||'',r.score,r.notes||''])});d.save('rekap-nilai-siswa.pdf')}
 return <div className="grades-page"><section className="panel"><div className="toolbar"><h3>Rekap Nilai Siswa</h3><div className="toolbar-actions"><button className="secondary" onClick={template}><Download size={16}/> Template Excel</button><button className="secondary" onClick={()=>{setImportOpen(true);setImportRows([]);setImportIssues([]);setImportName('')}}><Upload size={16}/> Import Excel</button><button className="secondary" onClick={exportX}><FileSpreadsheet size={16}/> Excel</button><button className="secondary" onClick={exportP}><FileText size={16}/> PDF</button><button className="primary" onClick={openNew}><Plus size={16}/> Tambah nilai</button></div></div><div className="form-grid grades-filters"><label>Filter siswa<select value={studentFilter} onChange={e=>setStudentFilter(e.target.value)}><option value="">Semua siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} ({s.nis||'tanpa NIS'})</option>)}</select></label><label>Semester<select value={semesterFilter} onChange={e=>setSemesterFilter(e.target.value)}><option>Semua</option><option>Ganjil</option><option>Genap</option></select></label><label>Cari mata pelajaran<input value={subjectFilter} onChange={e=>setSubjectFilter(e.target.value)} placeholder="Contoh: Matematika"/></label></div><div className="stat-grid"><div className="stat-card"><div className="stat-icon"><GraduationCap size={18}/></div><span>Jumlah entri nilai</span><strong>{filtered.length}</strong></div><div className="stat-card"><div className="stat-icon"><BookOpen size={18}/></div><span>Rata-rata nilai</span><strong>{average.toFixed(2)}</strong></div><div className="stat-card"><div className="stat-icon"><Users size={18}/></div><span>Siswa memiliki nilai</span><strong>{new Set(filtered.map(r=>r.student_id)).size}</strong></div><div className="stat-card"><div className="stat-icon"><Trophy size={18}/></div><span>Nilai tertinggi</span><strong>{scores.length?Math.max(...scores):'—'}</strong></div></div>{busy?<p>Memuat nilai...</p>:<div className="table-wrap">
  <table>
    <thead>
      <tr>
        <th>NIS</th>
        <th>Nama siswa</th>
        {matrixSubjects.map(subject=>(
          <th key={subject.id}>{subject.name}</th>
        ))}
      </tr>
    </thead>
    <tbody>
      {matrixStudents.map(s=>(
        <tr key={s.id}>
          <td>{s.nis||'—'}</td>
          <td>{s.name}</td>

          {matrixSubjects.map(subject=>{
            const cellRecords=filtered.filter(r=>
              r.student_id===s.id&&
              r.subject===subject.name
            );

            return (
              <td key={subject.id}>
                {cellRecords.length?(
                  cellRecords.map(record=>(
                    <div key={record.id} style={{marginBottom:'8px'}}>
                      {semesterFilter==='Semua'&&(
                        <small>{record.semester||'—'}: </small>
                      )}
                      <b>{record.score}</b>
                      <div className="row-actions">
                        <button
                          className="icon-btn"
                          title="Edit"
                          onClick={()=>openEdit(record)}
                        >
                          <Pencil size={16}/>
                        </button>
                        <button
                          className="icon-btn danger"
                          title="Hapus"
                          onClick={()=>remove(record)}
                        >
                          <Trash2 size={16}/>
                        </button>
                      </div>
                    </div>
                  ))
                ):'—'}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  </table>

  {!matrixStudents.length&&(
    <div className="empty">Belum ada siswa sesuai filter.</div>
  )}

  {matrixStudents.length&&!matrixSubjects.length&&(
    <div className="empty">
      Belum ada mata pelajaran aktif di Master Mata Pelajaran.
    </div>
  )}
</div>}</section>
 {modal&&<div className="overlay" onClick={()=>setModal(false)}><form className="modal" onSubmit={save} onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{editing?'Edit nilai':'Tambah nilai siswa'}</h3><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><div className="form-grid"><label>Siswa<select required value={form.student_id} onChange={e=>setForm({...form,student_id:e.target.value})}><option value="">Pilih siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} ({s.nis||'tanpa NIS'})</option>)}</select></label>
<label>Mata pelajaran
  <select
    required
    value={form.subject}
    onChange={e=>setForm({...form,subject:e.target.value})}
  >
    <option value="">Pilih Mata Pelajaran</option>
    {subjects.map(s=>(
      <option key={s.id} value={s.name}>{s.name}</option>
    ))}
  </select>
</label>
<label>Semester<select value={form.semester} onChange={e=>setForm({...form,semester:e.target.value})}><option>Ganjil</option><option>Genap</option></select></label><label>Nilai (0–100)<input required type="number" min="0" max="100" step="0.01" value={form.score} onChange={e=>setForm({...form,score:e.target.value})}/></label><label>Keterangan<textarea value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Batal</button><button className="primary" disabled={busy}>Simpan nilai</button></div></form></div>}
 {importOpen&&<div className="overlay" onClick={()=>!importBusy&&setImportOpen(false)}><section className="modal import-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>Import Nilai dari Excel</h3><button className="icon-btn" onClick={()=>!importBusy&&setImportOpen(false)}><X/></button></div><p className="muted">Gunakan template. Kolom wajib: NIS atau Nama Siswa, Mata Pelajaran, Semester, dan Nilai. Nilai harus 0–100.</p><div className="import-actions"><button className="secondary" onClick={template}><Download size={16}/> Unduh template</button><label className="secondary upload"><Upload size={16}/> Pilih file Excel<input hidden type="file" accept=".xlsx,.xls" onChange={e=>e.target.files?.[0]&&readExcel(e.target.files[0])}/></label></div>{importName&&<p className="muted">File: <b>{importName}</b></p>}{importRows.length>0&&<><div className="import-summary"><b>{importRows.length} baris terbaca</b><span>{importIssues.length?`${importIssues.length} masalah perlu diperbaiki`:'Format data valid'}</span></div>{importIssues.length>0&&<div className="import-errors">{importIssues.slice(0,15).map((x,i)=><div key={i}>{x}</div>)}</div>}<div className="table-wrap import-preview"><table><thead><tr><th>Baris</th><th>Siswa</th><th>Mapel</th><th>Semester</th><th>Nilai</th></tr></thead><tbody>{importRows.slice(0,15).map(r=><tr key={r.__row}><td>{r.__row}</td><td>{r.name||r.nis||'—'}</td><td>{r.subject}</td><td>{r.semester}</td><td>{Number.isFinite(r.score)?r.score:'—'}</td></tr>)}</tbody></table></div><p className="muted">Pratinjau maksimal 15 baris. Baris yang gagal dicocokkan atau nilainya tidak valid tidak akan diimpor. Data lama tidak dihapus.</p></>}<div className="modal-actions"><button className="secondary" disabled={importBusy} onClick={()=>setImportOpen(false)}>Batal</button><button className="primary" disabled={!importRows.length||importIssues.length>0||importBusy} onClick={importExcel}>{importBusy?'Mengimpor...':`Import ${importRows.length} nilai`}</button></div></section></div>}
 </div>
}
async function loadSubjects(){
  const {data,error}=await supabase
    .from('subjects')
    .select('id,name')
    .eq('is_active',true)
    .order('name');

  if(error){
    notify('Gagal memuat mata pelajaran: '+error.message);
  }else{
    setSubjects(data||[]);
  }
}

function SchedulePage({settings,notify,classId}){
 const days=['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
 const [records,setRecords]=useState([]),[busy,setBusy]=useState(false),[modal,setModal]=useState(false),[editing,setEditing]=useState(null);
 const blank=()=>({day:'Senin',start_time:'07:00',end_time:'08:00',subject:'',teacher:'',room:''});
 const [form,setForm]=useState(blank()),[dayFilter,setDayFilter]=useState('Semua'),[query,setQuery]=useState('');
 const [importOpen,setImportOpen]=useState(false),[importRows,setImportRows]=useState([]),[importIssues,setImportIssues]=useState([]),[importName,setImportName]=useState(''),[importBusy,setImportBusy]=useState(false);
 async function load(){setBusy(true);const {data,error}=await supabase.from('schedules').select('*');if(error)notify(`Gagal memuat jadwal: ${error.message}`);else setRecords((data||[]).sort((a,b)=>days.indexOf(a.day)-days.indexOf(b.day)||String(a.start_time).localeCompare(String(b.start_time))));setBusy(false)}
 useEffect(()=>{load()},[]);
 const filtered=records.filter(r=>(dayFilter==='Semua'||r.day===dayFilter)&&`${r.subject||''} ${r.teacher||''} ${r.room||''}`.toLowerCase().includes(query.toLowerCase()));
 const byDay=days.map(day=>({day,items:filtered.filter(r=>r.day===day)}));
 function openNew(){setEditing(null);setForm(blank());setModal(true)}
 function openEdit(r){setEditing(r);setForm({...blank(),...r,start_time:String(r.start_time||'').slice(0,5),end_time:String(r.end_time||'').slice(0,5)});setModal(true)}
 async function save(e){e.preventDefault();if(form.end_time<=form.start_time){notify('Jam selesai harus setelah jam mulai.');return}const conflict=records.find(r=>r.id!==editing?.id&&r.day===form.day&&form.start_time<String(r.end_time).slice(0,5)&&form.end_time>String(r.start_time).slice(0,5));if(conflict&&!confirm(`Jadwal bertabrakan dengan ${conflict.subject} (${String(conflict.start_time).slice(0,5)}–${String(conflict.end_time).slice(0,5)}). Tetap simpan?`))return;setBusy(true);const payload={class_id:classId,day:form.day,start_time:form.start_time,end_time:form.end_time,subject:form.subject.trim(),teacher:form.teacher.trim()||null,room:form.room.trim()||null};const result=editing?await supabase.from('schedules').update(payload).eq('id',editing.id):await supabase.from('schedules').insert(payload);setBusy(false);if(result.error){notify(`Gagal menyimpan jadwal: ${result.error.message}`);return}setModal(false);notify('Jadwal berhasil disimpan.');load()}
 async function remove(r){if(!confirm(`Hapus jadwal ${r.subject} hari ${r.day}?`))return;const {error}=await supabase.from('schedules').delete().eq('id',r.id);if(error)notify(error.message);else{notify('Jadwal dihapus.');load()}}
 function template(){const rows=[['Hari','Jam Mulai','Jam Selesai','Mata Pelajaran','Guru Pengampu','Ruang'],['Senin','07:00','08:00','Matematika','Nama Guru','VII-A']];const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=[{wch:14},{wch:14},{wch:14},{wch:24},{wch:24},{wch:14}];const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Jadwal');XLSX.writeFile(wb,'template-import-jadwal.xlsx')}
 function normTime(v){if(typeof v==='number'){const mins=Math.round(v*1440),h=Math.floor(mins/60)%24,m=mins%60;return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`}const s=String(v??'').trim();const m=s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);return m&&Number(m[1])<24&&Number(m[2])<60?`${m[1].padStart(2,'0')}:${m[2]}`:''}
 async function readExcel(file){try{setImportName(file.name);setImportRows([]);setImportIssues([]);const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}),ws=wb.Sheets[wb.SheetNames[0]],raw=XLSX.utils.sheet_to_json(ws,{defval:'',raw:true});const aliases={day:['hari','day'],start_time:['jam mulai','mulai','start time','start_time'],end_time:['jam selesai','selesai','end time','end_time'],subject:['mata pelajaran','mapel','subject'],teacher:['guru pengampu','guru','teacher'],room:['ruang','kelas','room']};const rows=raw.map((r,i)=>{const keys=Object.keys(r),get=k=>{const key=keys.find(x=>aliases[k].includes(String(x).trim().toLowerCase()));return key===undefined?'':r[key]};const rawDay=String(get('day')||'').trim().toLowerCase();return {__row:i+2,day:days.find(d=>d.toLowerCase()===rawDay)||'',start_time:normTime(get('start_time')),end_time:normTime(get('end_time')),subject:String(get('subject')||'').trim(),teacher:String(get('teacher')||'').trim(),room:String(get('room')||'').trim()}}).filter(r=>r.day||r.subject||r.start_time||r.end_time);const issues=[];rows.forEach(r=>{if(!r.day)issues.push(`Baris ${r.__row}: Hari tidak valid (Senin–Sabtu).`);if(!r.start_time||!r.end_time)issues.push(`Baris ${r.__row}: Jam mulai dan jam selesai wajib diisi dengan format HH:MM.`);else if(r.end_time<=r.start_time)issues.push(`Baris ${r.__row}: Jam selesai harus setelah jam mulai.`);if(!r.subject)issues.push(`Baris ${r.__row}: Mata pelajaran wajib diisi.`)});for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){const a=rows[i],b=rows[j];if(a.day&&a.day===b.day&&a.start_time&&a.end_time&&b.start_time&&b.end_time&&a.start_time<b.end_time&&a.end_time>b.start_time)issues.push(`Baris ${b.__row}: Jadwal bertabrakan dengan baris ${a.__row} pada hari ${a.day}.`)}setImportRows(rows);setImportIssues(issues);if(!rows.length)notify('Tidak ada baris jadwal yang dapat dibaca.')}catch(e){notify(`File Excel tidak dapat dibaca: ${e.message}`)}}
 async function importExcel(){if(!importRows.length||importIssues.length)return;setImportBusy(true);try{const {data:existing,error}=await supabase.from('schedules').select('day,start_time,end_time');if(error)throw error;const ready=[];const clashes=[];importRows.forEach(r=>{const hit=(existing||[]).some(x=>x.day===r.day&&r.start_time<String(x.end_time).slice(0,5)&&r.end_time>String(x.start_time).slice(0,5));if(hit)clashes.push(r);else ready.push({class_id:classId,day:r.day,start_time:r.start_time,end_time:r.end_time,subject:r.subject,teacher:r.teacher||null,room:r.room||null})});if(clashes.length&&!confirm(`${clashes.length} jadwal bertabrakan dengan jadwal yang sudah tersimpan. Impor hanya ${ready.length} baris yang tidak bertabrakan?`)){setImportBusy(false);return}if(ready.length){for(let i=0;i<ready.length;i+=100){const {error:e}=await supabase.from('schedules').insert(ready.slice(i,i+100));if(e)throw e}}setImportOpen(false);setImportRows([]);setImportIssues([]);notify(`${ready.length} jadwal berhasil diimpor. ${clashes.length} jadwal bertabrakan dilewati.`);load()}catch(e){notify(`Import jadwal gagal: ${e.message}`)}finally{setImportBusy(false)}}
 function exportX(){const data=filtered.map(r=>({Hari:r.day,'Jam Mulai':String(r.start_time||'').slice(0,5),'Jam Selesai':String(r.end_time||'').slice(0,5),'Mata Pelajaran':r.subject,'Guru Pengampu':r.teacher||'','Ruang':r.room||''}));const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(data),'Jadwal');XLSX.writeFile(wb,'jadwal-pelajaran.xlsx')}
 function exportP(){const d=new jsPDF({orientation:'landscape'});d.text(`${settings.school_name||'Sekolah'} - Jadwal Pelajaran`,14,15);autoTable(d,{startY:22,head:[['Hari','Jam','Mata Pelajaran','Guru','Ruang']],body:filtered.map(r=>[r.day,`${String(r.start_time||'').slice(0,5)}–${String(r.end_time||'').slice(0,5)}`,r.subject,r.teacher||'',r.room||''])});d.save('jadwal-pelajaran.pdf')}
 return <div className="attendance-page"><section className="panel"><div className="panel-title"><h3>Jadwal Pelajaran</h3><div className="toolbar-actions"><button className="secondary" onClick={template}><Download size={16}/> Template Excel</button><button className="secondary" onClick={()=>{setImportOpen(true);setImportRows([]);setImportIssues([]);setImportName('')}}><Upload size={16}/> Import Excel</button><button className="secondary" onClick={exportX}><FileSpreadsheet size={16}/> Excel</button><button className="secondary" onClick={exportP}><FileText size={16}/> PDF</button><button className="primary" onClick={openNew}><Plus size={16}/> Tambah jadwal</button></div></div><div className="form-grid"><label>Filter hari<select value={dayFilter} onChange={e=>setDayFilter(e.target.value)}><option>Semua</option>{days.map(d=><option key={d}>{d}</option>)}</select></label><label>Cari mata pelajaran / guru / ruang<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Contoh: Matematika"/></label></div><div className="stat-grid"><div className="stat-card"><span>Total jadwal</span><strong>{filtered.length}</strong></div><div className="stat-card"><span>Hari terjadwal</span><strong>{new Set(filtered.map(r=>r.day)).size}</strong></div><div className="stat-card"><span>Mata pelajaran</span><strong>{new Set(filtered.map(r=>r.subject?.trim().toLowerCase()).filter(Boolean)).size}</strong></div><div className="stat-card"><span>Guru pengampu</span><strong>{new Set(filtered.map(r=>r.teacher?.trim().toLowerCase()).filter(Boolean)).size}</strong></div></div>{busy?<p>Memuat jadwal...</p>:<div className="table-wrap"><table><thead><tr><th>Hari</th><th>Jam</th><th>Mata pelajaran</th><th>Guru pengampu</th><th>Ruang</th><th>Aksi</th></tr></thead><tbody>{byDay.flatMap(g=>g.items.map(r=><tr key={r.id}><td>{r.day}</td><td>{String(r.start_time||'').slice(0,5)}–{String(r.end_time||'').slice(0,5)}</td><td><b>{r.subject}</b></td><td>{r.teacher||'—'}</td><td>{r.room||'—'}</td><td><div className="row-actions"><button className="icon-btn" title="Edit" onClick={()=>openEdit(r)}><Pencil size={16}/></button><button className="icon-btn danger" title="Hapus" onClick={()=>remove(r)}><Trash2 size={16}/></button></div></td></tr>))}</tbody></table>{!filtered.length&&<div className="empty">Belum ada jadwal. Tambahkan manual atau impor dari Excel.</div>}</div>}</section>
 {modal&&<div className="overlay" onClick={()=>setModal(false)}><form className="modal" onSubmit={save} onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{editing?'Edit jadwal':'Tambah jadwal pelajaran'}</h3><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><div className="form-grid"><label>Hari<select value={form.day} onChange={e=>setForm({...form,day:e.target.value})}>{days.map(d=><option key={d}>{d}</option>)}</select></label><label>Jam mulai<input required type="time" value={form.start_time} onChange={e=>setForm({...form,start_time:e.target.value})}/></label><label>Jam selesai<input required type="time" value={form.end_time} onChange={e=>setForm({...form,end_time:e.target.value})}/></label><label>Guru pengampu<input value={form.teacher} onChange={e=>setForm({...form,teacher:e.target.value})}/></label><label>Ruang / kelas<input value={form.room} onChange={e=>setForm({...form,room:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Batal</button><button className="primary" disabled={busy}>Simpan jadwal</button></div></form></div>}
 {importOpen&&<div className="overlay" onClick={()=>!importBusy&&setImportOpen(false)}><section className="modal import-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>Import Jadwal dari Excel</h3><button className="icon-btn" onClick={()=>!importBusy&&setImportOpen(false)}><X/></button></div><p className="muted">Gunakan template. Kolom wajib: Hari, Jam Mulai, Jam Selesai, dan Mata Pelajaran. Format waktu HH:MM. Hari: Senin sampai Sabtu.</p><div className="import-actions"><button className="secondary" onClick={template}><Download size={16}/> Unduh template</button><label className="secondary upload"><Upload size={16}/> Pilih file Excel<input hidden type="file" accept=".xlsx,.xls" onChange={e=>e.target.files?.[0]&&readExcel(e.target.files[0])}/></label></div>{importName&&<p className="muted">File: <b>{importName}</b></p>}{importRows.length>0&&<><div className="import-summary"><b>{importRows.length} baris terbaca</b><span>{importIssues.length?`${importIssues.length} masalah perlu diperbaiki`:'Format data valid'}</span></div>{importIssues.length>0&&<div className="import-errors">{importIssues.slice(0,15).map((x,i)=><div key={i}>{x}</div>)}</div>}<div className="table-wrap import-preview"><table><thead><tr><th>Baris</th><th>Hari</th><th>Jam</th><th>Mata pelajaran</th><th>Guru</th><th>Ruang</th></tr></thead><tbody>{importRows.slice(0,15).map(r=><tr key={r.__row}><td>{r.__row}</td><td>{r.day||'—'}</td><td>{r.start_time}–{r.end_time}</td><td>{r.subject}</td><td>{r.teacher}</td><td>{r.room}</td></tr>)}</tbody></table></div><p className="muted">Pratinjau maksimal 15 baris. Jadwal yang bertabrakan dengan jadwal tersimpan akan dilewati. Data lama tidak dihapus.</p></>}<div className="modal-actions"><button className="secondary" disabled={importBusy} onClick={()=>setImportOpen(false)}>Batal</button><button className="primary" disabled={!importRows.length||importIssues.length>0||importBusy} onClick={importExcel}>{importBusy?'Mengimpor...':`Import ${importRows.length} jadwal`}</button></div></section></div>}
 </div>
}


function AdminConsole({profile,onSignOut,notify}){
 const [tab,setTab]=useState(()=>sessionStorage.getItem('admin_last_tab')||'students'),[classes,setClasses]=useState([]),[teachers,setTeachers]=useState([]),[teacherRecords,setTeacherRecords]=useState([]),[students,setStudents]=useState([]),[records,setRecords]=useState([]),[busy,setBusy]=useState(false),[classFilter,setClassFilter]=useState('all'),[search,setSearch]=useState('');
useEffect(()=>{sessionStorage.setItem('admin_last_tab',tab)},[tab]);
const [signed,setSigned]=useState({}); 
 const [form,setForm]=useState({
  teacher_record_id:'',
  full_name:'',
  email:'',
  password:'',
  class_id:'',
  class_name:'',
  level:'SMP',
  school_year:'2026/2027'
});
 const [studentForm,setStudentForm]=useState({id:'',class_id:'',nis:'',nisn:'',name:'',birth_place:'',birth_date:'',gender:'Laki-laki',address:'',parent_name:'',parent_phone:''});
 const [studentModal,setStudentModal]=useState(false);
 const [teacherModal,setTeacherModal]=useState(false);
 const [classModal,setClassModal]=useState(false);
  const [subjectRecords,setSubjectRecords]=useState([]);
  const [parentAccounts,setParentAccounts]=useState([]);
const [parentModal,setParentModal]=useState(false);
const [parentForm,setParentForm]=useState({student_id:'',password:''});
const [parentBusy,setParentBusy]=useState(false);
  const [resetModal,setResetModal]=useState(false);
const [resetTarget,setResetTarget]=useState(null);
const [resetPassword,setResetPassword]=useState('');
const [resetPasswordConfirm,setResetPasswordConfirm]=useState('');
const [resetBusy,setResetBusy]=useState(false);
 const [subjectModal,setSubjectModal]=useState(false);
 const [subjectForm,setSubjectForm]=useState({
  id:'',
  name:''
 });
const [classForm,setClassForm]=useState({
  id:'',
  class_name:'',
  level:'SMP',
  school_year:'2026/2027'
});
const [teacherForm,setTeacherForm]=useState({
  id:'',
  nip:'',
  nuptk:'',
  full_name:'',
  gender:'Laki-laki',
  birth_place:'',
  birth_date:'',
  education:'',
  phone:'',
  address:''
});
 const [adminImportOpen,setAdminImportOpen]=useState(false);
const [adminImportRows,setAdminImportRows]=useState([]);
const [adminImportIssues,setAdminImportIssues]=useState([]);
const [adminImportFile,setAdminImportFile]=useState('');
const [adminImportBusy,setAdminImportBusy]=useState(false);
 const ops=[['attendance','Absensi','attendance_date'],['student_notes','Catatan Perkembangan','note_date'],['discipline','Pelanggaran & Pembinaan','event_date'],['achievements','Prestasi','event_date'],['grades','Rekap Nilai','created_at'],['schedules','Jadwal Pelajaran','created_at']];
 
async function load(){
  setBusy(true);

  const [c,p,st,t,s]=await Promise.all([
    supabase.from('classes').select('*').order('class_name'),
    supabase.from('profiles').select('*').eq('role','wali_kelas').order('created_at',{ascending:false}),
    supabase.from('students').select('*').order('name'),
    supabase.from('teachers').select('*').order('full_name'),
    supabase.from('subjects').select('*').order('name')
  ]);

  if(c.error)notify(c.error.message);
  else setClasses(c.data||[]);

  if(p.error)notify(p.error.message);
  else setTeachers(p.data||[]);

  if(st.error)notify(st.error.message);
  else setStudents(st.data||[]);

  if(t.error)notify('Gagal memuat Data Guru: '+t.error.message);
  else setTeacherRecords(t.data||[]);

  if(s.error)notify('Gagal memuat Mata Pelajaran: '+s.error.message);
  else setSubjectRecords(s.data||[]);

const {data:parents,error:parentError}=await supabase
  .from('student_parent_accounts')
  .select('*')
  .order('created_at',{ascending:false});

if(parentError)notify('Gagal memuat akun Orang Tua: '+parentError.message);
else setParentAccounts(parents||[]);

  setBusy(false);
}

async function createParentAccount(e){
  e.preventDefault();

  const student=students.find(s=>s.id===parentForm.student_id);

  if(!student){
    notify('Pilih siswa terlebih dahulu.');
    return;
  }

  if(!/^\d{10}$/.test(student.nisn||'')){
    notify('NISN siswa harus terdiri dari 10 digit.');
    return;
  }

  if(parentForm.password.length<8){
    notify('Password minimal 8 karakter.');
    return;
  }

  setParentBusy(true);

  try{
    const {data,error}=await supabase.functions.invoke(
      'hyper-endpoint',
      {
        body:{
          nisn:student.nisn,
          password:parentForm.password
        }
      }
    );

    if(error)throw error;
    if(!data?.success)throw new Error(data?.error||'Gagal membuat akun.');

    notify('Akun Orang Tua berhasil dibuat.');
    setParentModal(false);
    setParentForm({student_id:'',password:''});
    await load();
  }catch(error){
    notify('Gagal membuat akun Orang Tua: '+error.message);
  }finally{
    setParentBusy(false);
  }
}

 async function loadOps(){
  const item=ops.find(x=>x[0]===tab);

  if(!item){
    setRecords([]);
    setSigned({});
    return;
  }

  setBusy(true);

  let q=supabase.from(item[0]).select('*');

  if(classFilter!=='all'){
    q=q.eq('class_id',classFilter);
  }

  const {data,error}=await q
    .order(item[2],{ascending:false})
    .limit(500);

  if(error){
    notify(error.message);
    setRecords([]);
    setSigned({});
    setBusy(false);
    return;
  }

  const rows=data||[];
  setRecords(rows);

  if(tab==='achievements'){
    const paths=[
      ...new Set(
        rows.flatMap(r=>[
          r.photo_path,
          r.certificate_path
        ]).filter(Boolean)
      )
    ];

    if(paths.length){
      const result=await supabase
        .storage
        .from('achievement-documents')
        .createSignedUrls(paths,3600);

      if(result.error){
        notify(`Gagal membuka dokumentasi: ${result.error.message}`);
        setSigned({});
      }else{
        const map={};

        (result.data||[]).forEach(x=>{
          if(x.path&&x.signedUrl){
            map[x.path]=x.signedUrl;
          }
        });

        setSigned(map);
      }
    }else{
      setSigned({});
    }
  }else{
    setSigned({});
  }

  setBusy(false);
}
 useEffect(()=>{load()},[]);useEffect(()=>{if(ops.some(x=>x[0]===tab))loadOps()},[tab,classFilter]);
function exportAttendanceExcel(){
  const rows=records.filter(r=>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||
    String(students.find(s=>s.id===r.student_id)?.name||'')
      .toLowerCase().includes(search.toLowerCase())
  );

  const data=rows.map(r=>({
    Tanggal:r.attendance_date||'',
    Kelas:classes.find(c=>c.id===r.class_id)?.class_name||'',
    Nama_Siswa:students.find(s=>s.id===r.student_id)?.name||'',
    Status_Kehadiran:r.status||'',
    Keterangan:r.notes||r.note||r.description||''
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(data);

  XLSX.utils.book_append_sheet(wb,ws,'Pemantauan Absensi');
  XLSX.writeFile(wb,'pemantauan-absensi-admin.xlsx');
}
function exportNotesExcel(){
  const rows=records.filter(r=>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||
    String(students.find(s=>s.id===r.student_id)?.name||'')
      .toLowerCase().includes(search.toLowerCase())
  );

  const data=rows.map(r=>({
    Tanggal:r.note_date||'',
    Kelas:classes.find(c=>c.id===r.class_id)?.class_name||'',
    Nama_Siswa:students.find(s=>s.id===r.student_id)?.name||'',
    Catatan:r.note||r.description||'',
    Keterangan:r.notes||''
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(data);

  XLSX.utils.book_append_sheet(wb,ws,'Catatan Perkembangan');
  XLSX.writeFile(wb,'pemantauan-catatan-perkembangan.xlsx');
}
function exportDisciplineExcel(){
  const rows=records.filter(r=>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||
    String(students.find(s=>s.id===r.student_id)?.name||'')
      .toLowerCase().includes(search.toLowerCase())
  );

  const data=rows.map(r=>({
    Tanggal:r.event_date||'',
    Kelas:classes.find(c=>c.id===r.class_id)?.class_name||'',
    Nama_Siswa:students.find(s=>s.id===r.student_id)?.name||'',
    Jenis_Pelanggaran:r.type||'',
    Kategori:r.category||'',
    Tingkat:r.severity||'',
    Uraian_Pelanggaran:r.description||'',
    Tindak_Lanjut:r.action_taken||''
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(data);

  XLSX.utils.book_append_sheet(wb,ws,'Pelanggaran Pembinaan');
  XLSX.writeFile(wb,'pemantauan-pelanggaran-pembinaan.xlsx');
}
function exportAchievementsExcel(){
  const rows=records.filter(r=>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||
    String(students.find(s=>s.id===r.student_id)?.name||'')
      .toLowerCase().includes(search.toLowerCase())
  );

  const data=rows.map(r=>({
    Tanggal:r.event_date||'',
    Kelas:classes.find(c=>c.id===r.class_id)?.class_name||'',
    Nama_Siswa:students.find(s=>s.id===r.student_id)?.name||'',
    Prestasi:r.achievement||'',
    Kategori:r.category||'',
    Tingkat:r.level||'',
    Penyelenggara:r.organizer||'',
    Keterangan:r.description||'',
    Foto:r.photo_path||'',
    Sertifikat:r.certificate_path||''
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(data);

  XLSX.utils.book_append_sheet(wb,ws,'Pemantauan Prestasi');
  XLSX.writeFile(wb,'pemantauan-prestasi-admin.xlsx');
}

function exportGradesExcel(){
  const rows=records.filter(r=>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||
    String(students.find(s=>s.id===r.student_id)?.name||'')
      .toLowerCase().includes(search.toLowerCase())
  );

  const data=rows.map(r=>({
    Kelas:classes.find(c=>c.id===r.class_id)?.class_name||'',
    Nama_Siswa:students.find(s=>s.id===r.student_id)?.name||'',
    Mata_Pelajaran:r.subject||'',
    Semester:r.semester||'',
    Nilai:r.score??'',
    Keterangan:r.notes||''
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb,ws,'Pemantauan Rekap Nilai');
  XLSX.writeFile(wb,'pemantauan-rekap-nilai-admin.xlsx');
}

function exportSchedulesExcel(){
  const rows=records.filter(r=>
    JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||
    String(students.find(s=>s.id===r.student_id)?.name||'')
      .toLowerCase().includes(search.toLowerCase())
  );

  const data=rows.map(r=>({
    Kelas:classes.find(c=>c.id===r.class_id)?.class_name||'',
    Hari:r.day||'',
    Jam_Mulai:String(r.start_time||'').slice(0,5),
    Jam_Selesai:String(r.end_time||'').slice(0,5),
    Mata_Pelajaran:r.subject||'',
    Guru_Pengampu:r.teacher||'',
    Ruang:r.room||''
  }));

  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb,ws,'Pemantauan Jadwal');
  XLSX.writeFile(wb,'pemantauan-jadwal-pelajaran-admin.xlsx');
}

function openSubject(row){
  setSubjectForm({
    id:row?.id||'',
    name:row?.name||''
  });
  setSubjectModal(true);
}

async function saveSubject(e){
  e.preventDefault();

  const name=subjectForm.name.trim();

  if(!name){
    notify('Nama mata pelajaran wajib diisi.');
    return;
  }

  setBusy(true);

  try{
    let result;

    if(subjectForm.id){
      result=await supabase
        .from('subjects')
        .update({name})
        .eq('id',subjectForm.id);
    }else{
      result=await supabase
        .from('subjects')
        .insert({name,is_active:true});
    }

    if(result.error){
      if(result.error.code==='23505'){
        notify('Mata pelajaran tersebut sudah terdaftar.');
      }else{
        notify('Gagal menyimpan: '+result.error.message);
      }
      return;
    }

    notify('Mata pelajaran berhasil disimpan.');
    setSubjectModal(false);
    setSubjectForm({id:'',name:''});
    await load();
  }catch(error){
    notify('Terjadi kesalahan: '+error.message);
  }finally{
    setBusy(false);
  }
}

async function toggleSubject(row){
  const next=!row.is_active;

  setBusy(true);

  try{
    const {error}=await supabase
      .from('subjects')
      .update({is_active:next})
      .eq('id',row.id);

    if(error){
      notify('Gagal mengubah status: '+error.message);
      return;
    }

    notify(next?'Mata pelajaran diaktifkan.':'Mata pelajaran dinonaktifkan.');
    await load();
  }finally{
    setBusy(false);
  }
}
 
 function chooseClass(id){const c=classes.find(x=>x.id===id);setForm(f=>({...f,class_id:id,class_name:c?.class_name||'',level:c?.level||f.level,school_year:c?.school_year||f.school_year}))}

async function create(e){
  e.preventDefault();

  if(!form.teacher_record_id){
    notify('Silakan pilih guru dari Data Guru.');
    return;
  }

  if(!form.class_id){
    notify('Silakan pilih kelas yang akan ditugaskan.');
    return;
  }

  setBusy(true);

  try{
    const selectedTeacher=teacherRecords.find(
      t=>t.id===form.teacher_record_id
    );

    if(!selectedTeacher || !selectedTeacher.is_active || selectedTeacher.profile_user_id){
      notify('Data guru tidak tersedia atau sudah memiliki akun.');
      return;
    }

    const {data,error}=await supabase.functions.invoke(
      'admin-create-teacher',
      {body:{
        full_name:selectedTeacher.full_name,
        email:form.email,
        password:form.password,
        class_id:form.class_id
      }}
    );

    if(error){
      notify(error.message);
      return;
    }

    if(data?.error){
      notify(data.error);
      return;
    }

    if(!data?.teacher?.id){
      notify('Akun berhasil diproses, tetapi ID akun tidak diterima.');
      return;
    }

    const {data:linked,error:linkError}=await supabase
      .from('teachers')
      .update({profile_user_id:data.teacher.id})
      .eq('id',form.teacher_record_id)
      .is('profile_user_id',null)
      .select('id')
      .maybeSingle();

    if(linkError || !linked){
      notify('Akun dan kelas berhasil dibuat, tetapi hubungan Data Guru belum tersimpan. Jangan membuat akun ulang. Hubungi saya untuk memperbaikinya.');
      await load();
      return;
    }

    notify('Akun Wali Kelas berhasil dibuat dan terhubung dengan Data Guru.');

    setForm({
      teacher_record_id:'',
      full_name:'',
      email:'',
      password:'',
      class_id:'',
      class_name:'',
      level:'SMP',
      school_year:'2026/2027'
    });

    await load();

  }catch(error){
    notify('Terjadi kesalahan: '+error.message);
  }finally{
    setBusy(false);
  }
}
 async function assignTeacher(classId,userId){setBusy(true);const {error}=await supabase.from('classes').update({teacher_user_id:userId||null,teacher_name:teachers.find(t=>t.user_id===userId)?.full_name||null}).eq('id',classId);setBusy(false);if(error)notify(error.message);else{notify('Penugasan Wali Kelas diperbarui.');load()}}
function downloadAdminStudentTemplate(){
 const headers=['NIS','NISN','Nama Lengkap','Tempat Lahir','Tanggal Lahir','Jenis Kelamin','Alamat','Nama Orang Tua','Telepon Orang Tua'];
 const example=['1001','0098765432','Contoh Nama Siswa','Surabaya','2012-05-17','Laki-laki','Jl. Contoh No. 1','Nama Orang Tua','081234567890'];
 const ws=XLSX.utils.aoa_to_sheet([headers,example]);
 ws['!cols']=headers.map(()=>({wch:22}));
 const wb=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(wb,ws,'Data Siswa');
 XLSX.writeFile(wb,'template-import-siswa-admin.xlsx');
}
async function resetTeacherPassword(){
  if(!resetTarget){
    notify('Akun Wali Kelas belum dipilih.');
    return;
  }

  if(resetPassword.length<8){
    notify('Password baru minimal 8 karakter.');
    return;
  }

  if(resetPassword!==resetPasswordConfirm){
    notify('Konfirmasi password tidak sama.');
    return;
  }

  setResetBusy(true);

  try{
    const {data,error}=await supabase.functions.invoke(
      'admin-reset-password',
      {
        body:{
          user_id:resetTarget.user_id,
          password:resetPassword
        }
      }
    );

    if(error){
      notify('Gagal mereset password: '+error.message);
      return;
    }

    if(data?.error){
      notify(data.error);
      return;
    }

    notify('Password Wali Kelas berhasil direset.');
    setResetModal(false);
    setResetTarget(null);
    setResetPassword('');
    setResetPasswordConfirm('');
  }finally{
    setResetBusy(false);
  }
}
function excelAdminDate(value){
 if(value===undefined||value===null||value==='')return null;
 if(typeof value==='number'){
  const d=XLSX.SSF.parse_date_code(value);
  return d?`${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`:null;
 }
 const v=String(value).trim();
 if(!v)return null;
 if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
 const m=v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
 return m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:null;
}

async function readAdminStudentExcel(file){
 try{
  setAdminImportFile(file.name);
  setAdminImportRows([]);
  setAdminImportIssues([]);

  const wb=XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});
  const ws=wb.Sheets[wb.SheetNames[0]];
  const raw=XLSX.utils.sheet_to_json(ws,{defval:'',raw:true});

  if(!raw.length){
   notify('File Excel belum berisi data siswa.');
   return;
  }

  const aliases={
   nis:['nis'],
   nisn:['nisn'],
   name:['nama lengkap','nama','name'],
   birth_place:['tempat lahir','birth place'],
   birth_date:['tanggal lahir','birth date'],
   gender:['jenis kelamin','gender'],
   address:['alamat','address'],
   parent_name:['nama orang tua','orang tua','parent name'],
   parent_phone:['telepon orang tua','no hp orang tua','nomor hp orang tua','parent phone']
  };

  const normalized=raw.map((r,index)=>{
   const keys=Object.keys(r);
   const get=field=>{
    const k=keys.find(key=>aliases[field].includes(String(key).trim().toLowerCase()));
    return k===undefined?'':r[k];
   };
   const g=String(get('gender')||'').trim().toLowerCase();

   return {
    __row:index+2,
    nis:String(get('nis')||'').trim(),
    nisn:String(get('nisn')||'').trim(),
    name:String(get('name')||'').trim(),
    birth_place:String(get('birth_place')||'').trim(),
    birth_date:excelAdminDate(get('birth_date')),
    gender:['l','laki-laki','laki laki','male'].includes(g)?'Laki-laki':['p','perempuan','female'].includes(g)?'Perempuan':'',
    address:String(get('address')||'').trim(),
    parent_name:String(get('parent_name')||'').trim(),
    parent_phone:String(get('parent_phone')||'').trim()
   };
  }).filter(r=>Object.entries(r).some(([k,v])=>k!=='__row'&&v!==''&&v!==null));

  const issues=[];
  const seenNis=new Set();
  const seenNisn=new Set();

  normalized.forEach(r=>{
   if(!r.name)issues.push(`Baris ${r.__row}: Nama lengkap wajib diisi.`);
   if(r.nis&&seenNis.has(r.nis))issues.push(`Baris ${r.__row}: NIS ${r.nis} ganda dalam file.`);
   if(r.nisn&&seenNisn.has(r.nisn))issues.push(`Baris ${r.__row}: NISN ${r.nisn} ganda dalam file.`);
   if(r.nis)seenNis.add(r.nis);
   if(r.nisn)seenNisn.add(r.nisn);
  });

  setAdminImportRows(normalized);
  setAdminImportIssues(issues);

  if(!normalized.length)notify('Tidak ada data siswa yang dapat dibaca.');
 }catch(e){
  notify(`File Excel tidak dapat dibaca: ${e.message}`);
 }
} 

async function saveAdminStudentImport() {
  if (!adminImportRows.length || adminImportIssues.length) return;

  if (!classFilter || classFilter === 'all') {
    notify('Pilih satu kelas terlebih dahulu pada Filter kelas.');
    return;
  }

  setAdminImportBusy(true);

  try {
    const { data: existing, error } = await supabase
      .from('students')
      .select('nis,nisn');

    if (error) throw error;

    const nisSet = new Set((existing || [])
      .map(s => String(s.nis || '').trim())
      .filter(Boolean));

    const nisnSet = new Set((existing || [])
      .map(s => String(s.nisn || '').trim())
      .filter(Boolean));

    const ready = [];
    const duplicates = [];

    adminImportRows.forEach(r => {
      if (
        (r.nis && nisSet.has(r.nis)) ||
        (r.nisn && nisnSet.has(r.nisn))
      ) {
        duplicates.push(r);
      } else {
        ready.push({
          nis: r.nis || null,
          nisn: r.nisn || null,
          name: r.name,
          birth_place: r.birth_place || null,
          birth_date: r.birth_date,
          gender: r.gender || null,
          address: r.address || null,
          parent_name: r.parent_name || null,
          parent_phone: r.parent_phone || null,
          class_id: classFilter
        });

        if (r.nis) nisSet.add(r.nis);
        if (r.nisn) nisnSet.add(r.nisn);
      }
    });

    if (!ready.length) {
      notify(`Tidak ada data baru. ${duplicates.length} siswa duplikat dilewati.`);
      return;
    }

    if (!confirm(
      `Akan mengimpor ${ready.length} siswa ke kelas ${classes.find(c => c.id === classFilter)?.class_name || ''}. ${duplicates.length} data duplikat akan dilewati. Data lama tidak diubah. Lanjutkan?`
    )) return;

    // Menyimpan seluruh data siswa terlebih dahulu.
    for (let i = 0; i < ready.length; i += 100) {
      const { error: insertError } = await supabase
        .from('students')
        .insert(ready.slice(i, i + 100));

      if (insertError) throw insertError;
    }

    // Membuat akun orang tua untuk setiap siswa yang berhasil diimpor.
    let accountSuccess = 0;
    const accountFailures = [];

    for (const student of ready) {
      const nisn = String(student.nisn || '').trim();

      if (!/^[0-9]{10}$/.test(nisn)) {
        accountFailures.push(
          `${student.name}: NISN harus terdiri dari 10 angka`
        );
        continue;
      }

      
const { data, error: accountError } =
  await supabase.functions.invoke('hyper-endpoint', {
    body: {
      nisn: String(student.nisn).trim()
    }
  });

if (accountError) {
  console.error('Kesalahan pembuatan akun orang tua:', accountError);

  let detail = accountError.message;

  try {
    const response = await accountError.context?.json();
    detail = response?.error || response?.message || detail;
  } catch (e) {
    console.error('Respons kesalahan tidak dapat dibaca:', e);
  }

  notify(
    'Siswa berhasil disimpan, tetapi akun orang tua gagal dibuat: ' + detail
  );
} else if (!data?.success) {
  console.error('Respons Edge Function:', data);

  notify(
    'Siswa berhasil disimpan, tetapi akun orang tua belum dibuat: ' +
    (data?.error || 'Terjadi kesalahan.')
  );
} else {
  console.log('Akun orang tua berhasil dibuat:', data);

  notify(
    'Siswa dan akun orang tua berhasil dibuat. Username dan password awal menggunakan NISN.'
  );
}

    }

    await load();

    setAdminImportOpen(false);
    setAdminImportRows([]);
    setAdminImportIssues([]);
    setAdminImportFile('');

    if (accountFailures.length === 0) {
      notify(
        `${ready.length} siswa berhasil diimpor dan ${accountSuccess} akun orang tua berhasil dibuat. ${duplicates.length} duplikat dilewati. Username dan password awal menggunakan NISN.`
      );
    } else {
      notify(
        `${ready.length} siswa berhasil diimpor. ${accountSuccess} akun orang tua berhasil dibuat, ${accountFailures.length} gagal dibuat. ${duplicates.length} duplikat dilewati. Periksa NISN dan akun yang gagal.`
      );

      console.error('Kegagalan pembuatan akun orang tua:', accountFailures);
    }

  } catch (e) {
    notify(`Import siswa gagal: ${e.message}. Data lama tidak dihapus.`);
  } finally {
    setAdminImportBusy(false);
  }
}

function openClass(row){
  setClassForm({
    id:row?.id||'',
    class_name:row?.class_name||'',
    level:row?.level||'SMP',
    school_year:row?.school_year||'2026/2027'
  });
  setClassModal(true);
}

async function saveClass(e){
  e.preventDefault();

  if(!classForm.class_name.trim()){
    notify('Nama kelas wajib diisi.');
    return;
  }

  if(!classForm.school_year.trim()){
    notify('Tahun pelajaran wajib diisi.');
    return;
  }

  setBusy(true);

  try{
    const payload={
      class_name:classForm.class_name.trim(),
      level:classForm.level,
      school_year:classForm.school_year.trim()
    };

    const result=classForm.id
      ?await supabase.from('classes').update(payload).eq('id',classForm.id)
      :await supabase.from('classes').insert(payload);

    if(result.error)throw result.error;

    await load();
    setClassModal(false);
    notify(classForm.id?'Data kelas berhasil diperbarui.':'Kelas baru berhasil ditambahkan.');
  }catch(error){
    notify('Gagal menyimpan kelas: '+error.message);
  }finally{
    setBusy(false);
  }
}

function openTeacher(row){
  setTeacherForm({
    id:row?.id||'',
    nip:row?.nip||'',
    nuptk:row?.nuptk||'',
    full_name:row?.full_name||'',
    gender:row?.gender||'Laki-laki',
    birth_place:row?.birth_place||'',
    birth_date:row?.birth_date||'',
    education:row?.education||'',
    phone:row?.phone||'',
    address:row?.address||''
  });
  setTeacherModal(true);
}

async function saveTeacher(e){
  e.preventDefault();

  if(!teacherForm.full_name.trim()){
    notify('Nama guru wajib diisi.');
    return;
  }

  setBusy(true);

  try{
    const payload={
      nip:teacherForm.nip.trim()||null,
      nuptk:teacherForm.nuptk.trim()||null,
      full_name:teacherForm.full_name.trim(),
      gender:teacherForm.gender||null,
      birth_place:teacherForm.birth_place.trim()||null,
      birth_date:teacherForm.birth_date||null,
      education:teacherForm.education.trim()||null,
      phone:teacherForm.phone.trim()||null,
      address:teacherForm.address.trim()||null
    };

    let result;

    if(teacherForm.id){
      result=await supabase
        .from('teachers')
        .update(payload)
        .eq('id',teacherForm.id);
    }else{
      result=await supabase
        .from('teachers')
        .insert(payload);
    }

    if(result.error)throw result.error;

    await load();
    setTeacherModal(false);
    notify(teacherForm.id?'Data guru berhasil diperbarui.':'Data guru berhasil ditambahkan.');
  }catch(error){
    notify('Gagal menyimpan data guru: '+error.message);
  }finally{
    setBusy(false);
  }
} 
 function openStudent(row){setStudentForm(row?{...row}: {id:'',class_id:classFilter==='all'?(classes[0]?.id||''):classFilter,nis:'',nisn:'',name:'',birth_place:'',birth_date:'',gender:'Laki-laki',address:'',parent_name:'',parent_phone:''});setStudentModal(true)}

async function saveStudent(e) {
  e.preventDefault();

  if (!studentForm.class_id) {
    notify('Pilih kelas siswa.');
    return;
  }

  setBusy(true);

  try {
    const payload = { ...studentForm };
    delete payload.id;

    // Jika mengedit siswa, cukup memperbarui data.
    if (studentForm.id) {
      const { error } = await supabase
        .from('students')
        .update(payload)
        .eq('id', studentForm.id);

      if (error) throw error;

      notify('Data siswa berhasil diperbarui.');
    } else {
      // Menyimpan siswa baru terlebih dahulu.
      const { data: student, error } = await supabase
        .from('students')
        .insert(payload)
        .select('id,nisn,name,is_active')
        .single();

      if (error) throw error;

      setStudentModal(false);

      // Membuat akun orang tua otomatis menggunakan NISN.
      if (!student.nisn || !/^[0-9]{10}$/.test(String(student.nisn))) {
        notify('Siswa berhasil disimpan, tetapi akun orang tua belum dibuat karena NISN harus terdiri dari 10 angka.');
      } else {
        const { data, error: accountError } =
          await supabase.functions.invoke('hyper-endpoint', {
            body: {
              nisn: String(student.nisn)
            }
          });

       if (accountError) {
  let detail = accountError.message;

  try {
    const response = await accountError.context.json();
    detail = response?.error || response?.message || detail;
  } catch (e) {}

  notify('Siswa berhasil disimpan, tetapi akun orang tua gagal dibuat: ' + detail);
} else if (!data?.success) {
          notify('Siswa berhasil disimpan, tetapi akun orang tua belum dibuat: ' + (data?.error || 'Terjadi kesalahan.'));
        } else {
          notify('Siswa dan akun orang tua berhasil dibuat. Username dan password awal menggunakan NISN.');
        }
      }
    }

    setStudentModal(false);
    await load();

  } catch (error) {
    notify('Gagal menyimpan data siswa: ' + error.message);
  } finally {
    setBusy(false);
  }
}
 async function setStudentActive(row,active){if(!confirm(`${active?'Aktifkan kembali':'Nonaktifkan'} siswa ${row.name}? Riwayat administrasinya tetap tersimpan.`))return;const {error}=await supabase.from('students').update({is_active:active}).eq('id',row.id);if(error)notify(`Gagal memperbarui status siswa: ${error.message}`);else{notify(`Siswa berhasil ${active?'diaktifkan kembali':'dinonaktifkan'}. Riwayat tetap tersimpan.`);load()}}
 const shownStudents=students.filter(s=>(classFilter==='all'||s.class_id===classFilter)&&JSON.stringify(s).toLowerCase().includes(search.toLowerCase()));
 const labels={attendance:'Absensi',student_notes:'Catatan Perkembangan',discipline:'Pelanggaran & Pembinaan',achievements:'Prestasi',grades:'Rekap Nilai',schedules:'Jadwal Pelajaran'};
 
const tabs=[
 ['students','Data Siswa'],
 ['parents','Akun Orang Tua'],
 ['teachers','Data Guru'],
 ['classes','Data Kelas'],
 ['subjects','Master Mata Pelajaran'],
 ['monitor','Pemantauan Administrasi'],
 ['homeroom','Pengaturan Wali Kelas']
];

 return <div className="app-shell"><aside className="sidebar"><div className="side-brand"><div className="brand-mark small"><School/></div><div><b>Administrasi Sekolah</b><small>Panel Admin</small></div></div><div className="class-chip">ADMIN SEKOLAH</div><nav>{tabs.map(([id,label])=><button key={id} className={tab===id||ops.some(x=>x[0]===tab)&&id==='monitor'?'nav-item active':'nav-item'} onClick={()=>setTab(id)}><ShieldCheck size={18}/><span>{label}</span></button>)}</nav><button className="nav-item logout" onClick={onSignOut}><LogOut size={18}/>Keluar</button></aside><main className="main"><header className="topbar"><div><span className="eyebrow">PANEL ADMINISTRATOR</span><h2>{tab==='students'?'Data Siswa Seluruh Kelas':tab==='parents'?'Akun Orang Tua':tab==='teachers'?'Data Guru':tab==='classes'?'Data Kelas':tab==='subjects'?'Master Mata Pelajaran':tab==='homeroom'?'Pengaturan Wali Kelas':'Pemantauan Administrasi'}</h2></div><span className="user-pill">{profile.email}</span></header><section className="welcome"><div><span className="eyebrow light">ADMIN SEKOLAH</span><h1>Selamat datang, Admin</h1><p>Kelola data siswa, kelas, akun Wali Kelas, dan pantau administrasi seluruh kelas.</p></div><div className="welcome-icon"><ShieldCheck size={42}/></div></section>
 <section className="panel"><div className="panel-title"><h3>{tab==='students'?'Data Siswa':tab==='parents'?'Akun Orang Tua':tab==='teachers'?'Data Guru':tab==='classes'?'Data Kelas':tab==='subjects'?'Master Mata Pelajaran':tab==='homeroom'?'Pengaturan Wali Kelas':'Data Administrasi (Baca Saja)'}</h3><button className="secondary" onClick={()=>{load();if(ops.some(x=>x[0]===tab))loadOps()}}><RefreshCw size={15}/> Muat ulang</button></div>
 <div className="form-grid"><label>Filter kelas<select value={classFilter} onChange={e=>setClassFilter(e.target.value)}><option value="all">Semua kelas</option>{classes.map(c=><option key={c.id} value={c.id}>{c.class_name} · {c.school_year}</option>)}</select></label>{tab!=='classes'&&<label>Pencarian<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama, NIS, atau data..."/></label>}</div>
 {tab==='students'&&<>
<div className="toolbar-actions">
 <button className="primary" onClick={()=>openStudent()}>
  <Plus size={16}/> Tambah siswa
 </button>
 <button className="secondary" onClick={()=>downloadAdminStudentTemplate()}>
  <FileSpreadsheet size={16}/> Download Template
 </button>
 <button className="secondary" onClick={()=>{
  if(!classFilter||classFilter==='all'){
   notify('Pilih satu kelas terlebih dahulu pada Filter kelas.');
   return;
  }
  setAdminImportOpen(true);
  setAdminImportRows([]);
  setAdminImportIssues([]);
  setAdminImportFile('');
 }}>
  <Upload size={16}/> Import Excel Siswa
 </button>
</div><div className="stat-grid"><div className="stat-card"><span>Total siswa sesuai filter</span><strong>{shownStudents.length}</strong></div><div className="stat-card"><span>Total kelas</span><strong>{classes.length}</strong></div></div><div className="table-wrap"><table><thead><tr><th>NIS</th><th>NISN</th><th>Nama</th><th>Kelas</th><th>Jenis Kelamin</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{shownStudents.map(s=><tr key={s.id}><td>{s.nis||'—'}</td><td>{s.nisn||'—'}</td><td>{s.name}</td><td>{classes.find(c=>c.id===s.class_id)?.class_name||'—'}</td><td>{s.gender||'—'}</td><td>{s.is_active===false?'Nonaktif':'Aktif'}</td><td><div className="row-actions"><button className="icon-btn" title="Edit" onClick={()=>openStudent(s)}><Pencil size={16}/></button><button className="secondary" onClick={()=>setStudentActive(s,s.is_active===false)}>{s.is_active===false?'Aktifkan':'Nonaktifkan'}</button></div></td></tr>)}</tbody></table>{!shownStudents.length&&<div className="empty">Belum ada siswa pada filter ini.</div>}</div></>}
{tab==='parents'&&<>
  <div className="toolbar">
    <p>Kelola akun login Orang Tua berdasarkan NISN siswa.</p>
    <button className="primary" onClick={()=>{
      setParentForm({student_id:'',password:''});
      setParentModal(true);
    }}>
      + Buat Akun Orang Tua
    </button>
  </div>

  <div className="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Nama Siswa</th>
          <th>NISN</th>
          <th>Status Akun</th>
          <th>Password Awal</th>
        </tr>
      </thead>
      <tbody>
        {parentAccounts.map(account=>{
          const student=students.find(s=>s.id===account.student_id);
          return <tr key={account.id}>
            <td>{student?.name||'Siswa tidak ditemukan'}</td>
            <td>{account.username_nisn}</td>
            <td>{account.is_active?'Aktif':'Nonaktif'}</td>
            <td>{account.must_change_password?'Belum diganti':'Sudah diganti'}</td>
          </tr>;
        })}
        {!parentAccounts.length&&<tr>
          <td colSpan="4">Belum ada akun Orang Tua.</td>
        </tr>}
      </tbody>
    </table>
  </div>
</>}
{tab==='teachers'&&<>
  <div className="toolbar-actions">
    <button className="primary" onClick={()=>openTeacher()}>
      <Plus size={16}/> Tambah Guru
    </button>
  </div>

  <div className="stat-grid">
    <div className="stat-card">
      <span>Total guru</span>
      <strong>{teacherRecords.length}</strong>
    </div>
    <div className="stat-card">
      <span>Guru aktif</span>
      <strong>{teacherRecords.filter(t=>t.is_active).length}</strong>
    </div>
  </div>

  <div className="table-wrap">
    <table>
      <thead>
        <tr>
          <th>NIP</th>
          <th>NUPTK</th>
          <th>Nama Lengkap</th>
          <th>Jenis Kelamin</th>
          <th>Pendidikan</th>
          <th>Telepon</th>
          <th>Status</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
        {teacherRecords
          .filter(t=>JSON.stringify(t).toLowerCase().includes(search.toLowerCase()))
          .map(t=><tr key={t.id}>
            <td>{t.nip||'—'}</td>
            <td>{t.nuptk||'—'}</td>
            <td>{t.full_name}</td>
            <td>{t.gender||'—'}</td>
            <td>{t.education||'—'}</td>
            <td>{t.phone||'—'}</td>
            <td>{t.is_active?'Aktif':'Nonaktif'}</td>
            <td>
              <button className="icon-btn" title="Edit" onClick={()=>openTeacher(t)}>
                <Pencil size={16}/>
              </button>
            </td>
          </tr>)}
      </tbody>
    </table>

    {!teacherRecords.length&&
      <div className="empty">Belum ada data guru. Silakan tambah guru.</div>
    }
  </div>
</>}

{tab==='monitor'&&<><div className="toolbar-actions">{ops.map(([id,label])=><button key={id} className={tab===id?'primary':'secondary'} onClick={()=>setTab(id)}>{label}</button>)}</div><p className="muted">Admin hanya dapat melihat data berikut. Penginputan dan perubahan tetap menjadi tugas Wali Kelas.</p></>}
{ops.some(x=>x[0]===tab)&&<div className="toolbar-actions">{ops.map(([id,label])=><button key={id} className={tab===id?'primary':'secondary'} onClick={()=>setTab(id)}>{label}</button>)}</div>}
 {ops.some(x=>x[0]===tab)&&<>
  <div className="toolbar-actions" style={{marginTop:'12px'}}>
    {tab==='attendance'&&
      <button className="secondary" onClick={exportAttendanceExcel}>
        <FileSpreadsheet size={16}/> Export Excel Absensi
      </button>
    }
{tab==='student_notes'&&
  <button className="secondary" onClick={exportNotesExcel}>
    <FileSpreadsheet size={16}/> Export Excel Catatan
  </button>
}
{tab==='discipline'&&
  <button className="secondary" onClick={exportDisciplineExcel}>
    <FileSpreadsheet size={16}/> Export Excel Pelanggaran
  </button>
}
{tab==='achievements'&&
  <button className="secondary" onClick={exportAchievementsExcel}>
    <FileSpreadsheet size={16}/> Export Excel Prestasi
  </button>
}
{tab==='grades'&&
  <button className="secondary" onClick={exportGradesExcel}>
    <FileSpreadsheet size={16}/> Export Excel Rekap Nilai
  </button>
}
{tab==='schedules'&&
  <button className="secondary" onClick={exportSchedulesExcel}>
    <FileSpreadsheet size={16}/> Export Excel Jadwal Pelajaran
  </button>
}
  </div>
  <p className="muted">Mode baca saja untuk Admin Sekolah.</p><div className="table-wrap"><table><thead>{tab==='discipline'?<tr><th>Tanggal</th><th>Kelas</th><th>Nama Siswa</th><th>Jenis</th><th>Kategori</th><th>Tingkat</th><th>Uraian Pelanggaran</th><th>Tindak Lanjut / Pembinaan</th></tr>:tab==='achievements'?<tr><th>Tanggal</th><th>Kelas</th><th>Nama Siswa</th><th>Prestasi</th><th>Kategori</th><th>Tingkat</th><th>Penyelenggara</th><th>Keterangan</th><th>Dokumentasi</th></tr>:tab==='grades'?<tr><th>Kelas</th><th>Nama Siswa</th><th>Mata Pelajaran</th><th>Semester</th><th>Nilai</th><th>Keterangan</th></tr>:tab==='schedules'?<tr><th>Kelas</th><th>Hari</th><th>Jam</th><th>Mata Pelajaran</th><th>Guru Pengampu</th><th>Ruang</th></tr>:<tr><th>Tanggal</th><th>Kelas</th><th>Nama Siswa</th><th>Ringkasan data</th></tr>}</thead><tbody>{records.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase())||String(students.find(s=>s.id===r.student_id)?.name||'').toLowerCase().includes(search.toLowerCase())).map(r=><tr key={r.id}>{tab==='discipline'?<><td>{r.event_date||r.created_at||'—'}</td><td>{classes.find(c=>c.id===r.class_id)?.class_name||'—'}</td><td>{students.find(s=>s.id===r.student_id)?.name||'—'}</td><td>{r.type||'—'}</td><td>{r.category||'—'}</td><td>{r.severity||'—'}</td><td>{r.description||'—'}</td><td>{r.action_taken||'—'}</td></>:tab==='achievements'?<><td>{r.event_date||'—'}</td><td>{classes.find(c=>c.id===r.class_id)?.class_name||'—'}</td><td>{students.find(s=>s.id===r.student_id)?.name||'—'}</td><td>{r.achievement||'—'}</td><td>{r.category||'—'}</td><td>{r.level||'—'}</td><td>{r.organizer||'—'}</td><td>{r.description||'—'}</td><td>
  {r.photo_path && signed[r.photo_path] && (
    <a href={signed[r.photo_path]} target="_blank" rel="noreferrer">
      Lihat foto
    </a>
  )}
  {r.certificate_path && signed[r.certificate_path] && (
    <>
      {' '}
      <a href={signed[r.certificate_path]} target="_blank" rel="noreferrer">
        Lihat sertifikat
      </a>
    </>
  )}
  {!r.photo_path && !r.certificate_path && '—'}
  {(r.photo_path || r.certificate_path) &&
    !signed[r.photo_path] && !signed[r.certificate_path] && 'Dokumen belum dapat dibuka'}
</td></>:tab==='grades'?<><td>{classes.find(c=>c.id===r.class_id)?.class_name||'—'}</td><td>{students.find(s=>s.id===r.student_id)?.name||'—'}</td><td>{r.subject||'—'}</td><td>{r.semester||'—'}</td><td>{r.score??'—'}</td><td>{r.notes||'—'}</td></>:tab==='schedules'?<><td>{classes.find(c=>c.id===r.class_id)?.class_name||'—'}</td><td>{r.day||'—'}</td><td>{r.start_time&&r.end_time?`${String(r.start_time).slice(0,5)}–${String(r.end_time).slice(0,5)}`:r.start_time?String(r.start_time).slice(0,5):'—'}</td><td>{r.subject||'—'}</td><td>{r.teacher||'—'}</td><td>{r.room||'—'}</td></>:<><td>{r.attendance_date||r.note_date||r.event_date||r.created_at||'—'}</td><td>{classes.find(c=>c.id===r.class_id)?.class_name||'—'}</td><td>{students.find(s=>s.id===r.student_id)?.name||'—'}</td><td>{r.status||r.note||r.description||r.type||'Data administrasi'}</td></>}</tr>)}</tbody></table>{!records.length&&<div className="empty">Belum ada data atau data tidak dapat diakses.</div>}</div></>}

{tab==='classes'&&<>
  <div className="toolbar-actions">
    <button className="primary" onClick={()=>openClass()}>
      <Plus size={16}/> Tambah Kelas
    </button>
  </div>

  <div className="stat-grid">
    <div className="stat-card">
      <span>Total kelas</span>
      <strong>{classes.length}</strong>
    </div>
  </div>

  <div className="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Nama Kelas</th>
          <th>Jenjang</th>
          <th>Tahun Pelajaran</th>
          <th>Wali Kelas</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
        {classes.map(c=><tr key={c.id}>
          <td>{c.class_name}</td>
          <td>{c.level||'—'}</td>
          <td>{c.school_year}</td>
          <td>{c.teacher_name||'Belum ditugaskan'}</td>
          <td>
            <button className="icon-btn" title="Edit kelas" onClick={()=>openClass(c)}>
              <Pencil size={16}/>
            </button>
          </td>
        </tr>)}
      </tbody>
    </table>

    {!classes.length&&
      <div className="empty">Belum ada data kelas.</div>
    }
  </div>
</>}
 
{tab==='subjects'&&<>
  <div className="toolbar-actions">
    <button className="primary" onClick={()=>openSubject()}>
      <Plus size={16}/> Tambah Mata Pelajaran
    </button>
  </div>

  <div className="stat-grid">
    <div className="stat-card">
      <span>Total Mata Pelajaran</span>
      <strong>{subjectRecords.length}</strong>
    </div>
    <div className="stat-card">
      <span>Mata Pelajaran Aktif</span>
      <strong>{subjectRecords.filter(s=>s.is_active).length}</strong>
    </div>
  </div>

  <div className="table-wrap">
    <table>
      <thead>
        <tr>
          <th>No.</th>
          <th>Nama Mata Pelajaran</th>
          <th>Status</th>
          <th>Aksi</th>
        </tr>
      </thead>
      <tbody>
        {subjectRecords.map((s,i)=><tr key={s.id}>
          <td>{i+1}</td>
          <td>{s.name}</td>
          <td>
            <span className={s.is_active?'status-active':'status-inactive'}>
              {s.is_active?'Aktif':'Nonaktif'}
            </span>
          </td>
          <td>
            <button
              className="icon-btn"
              title="Edit mata pelajaran"
              onClick={()=>openSubject(s)}
            >
              <Pencil size={16}/>
            </button>
            <button
              className="icon-btn"
              title={s.is_active?'Nonaktifkan':'Aktifkan'}
              onClick={()=>toggleSubject(s)}
            >
              {s.is_active?'Nonaktifkan':'Aktifkan'}
            </button>
          </td>
        </tr>)}
      </tbody>
    </table>

    {!subjectRecords.length&&
      <div className="empty">Belum ada mata pelajaran.</div>
    }
  </div>
</>}

 {tab==='homeroom'&&<><div className="dashboard-grid"><section className="panel"><h3><UserPlus size={18}/> Tambah Akun Wali Kelas</h3>
<form onSubmit={create} className="form-grid">
  <label>Pilih guru dari Data Guru
    <select
      required
      value={form.teacher_record_id}
      onChange={e=>{
        const selected=teacherRecords.find(t=>t.id===e.target.value);
        setForm({
          ...form,
          teacher_record_id:e.target.value,
          full_name:selected?.full_name||''
        });
      }}
    >
      <option value="">— Pilih guru —</option>
      {teacherRecords
        .filter(t=>t.is_active&&!t.profile_user_id&&!teachers.some(a=>
          a.full_name?.trim().toLowerCase()===t.full_name.trim().toLowerCase()
        ))
        .map(t=><option key={t.id} value={t.id}>{t.full_name}</option>)}
    </select>
  </label>
  <label>Email login
    <input required type="email" value={form.email}
      onChange={e=>setForm({...form,email:e.target.value})}/>
  </label>
  <label>Kata sandi awal
    <input required minLength={8} type="password" value={form.password}
      onChange={e=>setForm({...form,password:e.target.value})}/>
  </label>
  <label>Kelas yang akan ditugaskan
    <select required value={form.class_id}
      onChange={e=>chooseClass(e.target.value)}>
      <option value="">— Pilih kelas —</option>
      {classes.filter(c=>!c.teacher_user_id).map(c=>
        <option key={c.id} value={c.id}>{c.class_name} · {c.school_year}</option>
      )}
    </select>
  </label>
  <button className="primary" disabled={busy}>
    {busy?'Menyimpan...':'Buat akun & tugaskan kelas'}
  </button>
</form>
</section><section className="panel"><h3>Daftar kelas dan penugasan</h3><div className="table-wrap"><table><thead><tr><th>Kelas</th><th>Jenjang / Tahun</th><th>Akun Wali Kelas</th></tr></thead><tbody>{classes.map(c=><tr key={c.id}><td>{c.class_name}</td><td>{c.level||'—'} / {c.school_year}</td><td><select value={c.teacher_user_id||''} onChange={e=>assignTeacher(c.id,e.target.value)}><option value="">Belum ditugaskan</option>{teachers.map(t=><option key={t.user_id} value={t.user_id}>{t.full_name||t.email}</option>)}</select></td></tr>)}</tbody></table></div><h3>Akun Wali Kelas</h3><div className="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{teachers.map(t=><tr key={t.user_id}><td>{t.full_name||'—'}</td><td>{t.email}</td><td>{t.is_active?'Aktif':'Nonaktif'}</td>
<td>
  {t.is_active&&(
    <button
      type="button"
      className="secondary"
      onClick={()=>{
        setResetTarget(t);
        setResetPassword('');
        setResetPasswordConfirm('');
        setResetModal(true);
      }}
    >
      Reset Password
    </button>
  )}
</td></tr>)}</tbody></table></div></section>

{resetModal&&resetTarget&&(
  <div className="overlay" onClick={()=>{
    if(!resetBusy)setResetModal(false);
  }}>
    <form
      className="modal"
      onSubmit={e=>{
        e.preventDefault();
        resetTeacherPassword();
      }}
      onClick={e=>e.stopPropagation()}
    >
      <div className="modal-head">
        <h3>Reset Password Wali Kelas</h3>
        <button type="button" className="icon-btn"
          onClick={()=>setResetModal(false)}>
          <X/>
        </button>
      </div>

      <p>Akun: <b>{resetTarget.full_name||resetTarget.email}</b></p>

      <label>Password Baru
        <input type="password" required minLength={8}
          value={resetPassword}
          onChange={e=>setResetPassword(e.target.value)}
          placeholder="Minimal 8 karakter"/>
      </label>

      <label>Ulangi Password Baru
        <input type="password" required minLength={8}
          value={resetPasswordConfirm}
          onChange={e=>setResetPasswordConfirm(e.target.value)}
          placeholder="Ulangi password baru"/>
      </label>

      <div className="modal-actions">
        <button type="button" className="secondary"
          onClick={()=>setResetModal(false)} disabled={resetBusy}>
          Batal
        </button>
        <button type="submit" className="primary" disabled={resetBusy}>
          {resetBusy?'Memproses...':'Simpan Password Baru'}
        </button>
      </div>
    </form>
  </div>
)}

</div></>}
 </section><footer>© {new Date().getFullYear()} Administrasi Wali Kelas</footer></main>
 {studentModal&&<div className="overlay" onClick={()=>setStudentModal(false)}><form className="modal" onSubmit={saveStudent} onClick={e=>e.stopPropagation()}><div className="modal-head"><h3>{studentForm.id?'Ubah Data Siswa':'Tambah Siswa'}</h3><button type="button" className="icon-btn" onClick={()=>setStudentModal(false)}><X/></button></div><div className="form-grid"><label>Kelas<select required value={studentForm.class_id} onChange={e=>setStudentForm({...studentForm,class_id:e.target.value})}>{classes.map(c=><option key={c.id} value={c.id}>{c.class_name} · {c.school_year}</option>)}</select></label><label>NIS<input value={studentForm.nis||''} onChange={e=>setStudentForm({...studentForm,nis:e.target.value})}/></label><label>NISN<input value={studentForm.nisn||''} onChange={e=>setStudentForm({...studentForm,nisn:e.target.value})}/></label><label>Nama lengkap<input required value={studentForm.name||''} onChange={e=>setStudentForm({...studentForm,name:e.target.value})}/></label><label>Tempat lahir<input value={studentForm.birth_place||''} onChange={e=>setStudentForm({...studentForm,birth_place:e.target.value})}/></label><label>Tanggal lahir<input type="date" value={studentForm.birth_date||''} onChange={e=>setStudentForm({...studentForm,birth_date:e.target.value})}/></label><label>Jenis kelamin<select value={studentForm.gender||'Laki-laki'} onChange={e=>setStudentForm({...studentForm,gender:e.target.value})}><option>Laki-laki</option><option>Perempuan</option></select></label><label>Nama orang tua<input value={studentForm.parent_name||''} onChange={e=>setStudentForm({...studentForm,parent_name:e.target.value})}/></label><label>Telepon orang tua<input value={studentForm.parent_phone||''} onChange={e=>setStudentForm({...studentForm,parent_phone:e.target.value})}/></label><label>Alamat<textarea value={studentForm.address||''} onChange={e=>setStudentForm({...studentForm,address:e.target.value})}/></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setStudentModal(false)}>Batal</button><button className="primary" disabled={busy}>Simpan siswa</button></div></form></div>}

{teacherModal&&<div className="overlay" onClick={()=>setTeacherModal(false)}>
  <form className="modal" onSubmit={saveTeacher} onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
      <h3>{teacherForm.id?'Ubah Data Guru':'Tambah Guru'}</h3>
      <button type="button" className="icon-btn" onClick={()=>setTeacherModal(false)}><X/></button>
    </div>

    <div className="form-grid">
      <label>NIP
        <input value={teacherForm.nip} onChange={e=>setTeacherForm({...teacherForm,nip:e.target.value})}/>
      </label>
      <label>NUPTK
        <input value={teacherForm.nuptk} onChange={e=>setTeacherForm({...teacherForm,nuptk:e.target.value})}/>
      </label>
      <label>Nama lengkap
        <input required value={teacherForm.full_name} onChange={e=>setTeacherForm({...teacherForm,full_name:e.target.value})}/>
      </label>
      <label>Jenis kelamin
        <select value={teacherForm.gender} onChange={e=>setTeacherForm({...teacherForm,gender:e.target.value})}>
          <option>Laki-laki</option>
          <option>Perempuan</option>
        </select>
      </label>
      <label>Tempat lahir
        <input value={teacherForm.birth_place} onChange={e=>setTeacherForm({...teacherForm,birth_place:e.target.value})}/>
      </label>
      <label>Tanggal lahir
        <input type="date" value={teacherForm.birth_date} onChange={e=>setTeacherForm({...teacherForm,birth_date:e.target.value})}/>
      </label>
      <label>Pendidikan terakhir
  <select
    value={teacherForm.education}
    onChange={e=>setTeacherForm({...teacherForm,education:e.target.value})}
  >
    <option value="">-- Pilih pendidikan --</option>
    <option value="SD">SD</option>
    <option value="SMP">SMP</option>
    <option value="SMA">SMA</option>
    <option value="SMK">SMK</option>
    <option value="D1">Diploma 1 (D1)</option>
    <option value="D2">Diploma 2 (D2)</option>
    <option value="D3">Diploma 3 (D3)</option>
    <option value="D4">Diploma 4 (D4)</option>
    <option value="S1">Sarjana (S1)</option>
    <option value="S2">Magister (S2)</option>
    <option value="S3">Doktor (S3)</option>
  </select>
</label>
      <label>Nomor telepon
        <input value={teacherForm.phone} onChange={e=>setTeacherForm({...teacherForm,phone:e.target.value})}/>
      </label>
      <label>Alamat
        <textarea value={teacherForm.address} onChange={e=>setTeacherForm({...teacherForm,address:e.target.value})}/>
      </label>
    </div>

    <div className="modal-actions">
      <button type="button" className="secondary" onClick={()=>setTeacherModal(false)}>Batal</button>
      <button className="primary" disabled={busy}>
        Simpan Guru
      </button>
    </div>
  </form>
</div>}


{classModal&&<div className="overlay" onClick={()=>setClassModal(false)}>
  <form className="modal" onSubmit={saveClass} onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
      <h3>{classForm.id?'Edit Data Kelas':'Tambah Kelas Baru'}</h3>
      <button type="button" className="icon-btn" onClick={()=>setClassModal(false)}>
        <X/>
      </button>
    </div>

    <div className="form-grid">
      <label>Nama kelas
        <input
          required
          value={classForm.class_name}
          onChange={e=>setClassForm({...classForm,class_name:e.target.value})}
          placeholder="Contoh: 7A, 8B, 9G"
        />
      </label>

      <label>Jenjang
        <select
          value={classForm.level}
          onChange={e=>setClassForm({...classForm,level:e.target.value})}
        >
          <option>SMP</option>
          <option>SMA</option>
          <option>SD</option>
          <option>SMK</option>
        </select>
      </label>

      <label>Tahun pelajaran
        <input
          required
          value={classForm.school_year}
          onChange={e=>setClassForm({...classForm,school_year:e.target.value})}
          placeholder="2026/2027"
        />
      </label>
    </div>

    <div className="modal-actions">
      <button type="button" className="secondary" onClick={()=>setClassModal(false)}>
        Batal
      </button>
      <button className="primary" disabled={busy}>
        Simpan Kelas
      </button>
    </div>
  </form>
</div>}

{subjectModal&&<div className="overlay" onClick={()=>setSubjectModal(false)}>
  <form className="modal" onSubmit={saveSubject} onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
      <h3>{subjectForm.id?'Edit Mata Pelajaran':'Tambah Mata Pelajaran'}</h3>
      <button type="button" className="icon-btn" onClick={()=>setSubjectModal(false)}>
        <X/>
      </button>
    </div>

    <div className="form-grid">
      <label>Nama mata pelajaran
        <input
          required
          autoFocus
          value={subjectForm.name}
          onChange={e=>setSubjectForm({...subjectForm,name:e.target.value})}
          placeholder="Contoh: Matematika"
        />
      </label>
    </div>

    <div className="modal-actions">
      <button type="button" className="secondary" onClick={()=>setSubjectModal(false)}>
        Batal
      </button>
      <button className="primary" disabled={busy}>
        Simpan Mata Pelajaran
      </button>
    </div>
  </form>
</div>}

{parentModal&&<div className="overlay" onClick={()=>setParentModal(false)}>
  <form className="modal" onSubmit={createParentAccount} onClick={e=>e.stopPropagation()}>
    <div className="modal-head">
      <h3>Buat Akun Orang Tua</h3>
      <button type="button" className="icon-btn" onClick={()=>setParentModal(false)}>
        <X/>
      </button>
    </div>

    <div className="form-grid">
      <label>Pilih Siswa
        <select required value={parentForm.student_id}
          onChange={e=>setParentForm({...parentForm,student_id:e.target.value})}>
          <option value="">Pilih siswa</option>
          {students.filter(s=>s.is_active!==false&&/^\d{10}$/.test(s.nisn||'')).map(s=>
            <option key={s.id} value={s.id}>
              {s.name} — {s.nisn}
            </option>
          )}
        </select>
      </label>

      <label>Password Awal
        <input type="password" minLength="8" required
          value={parentForm.password}
          onChange={e=>setParentForm({...parentForm,password:e.target.value})}
          placeholder="Minimal 8 karakter"/>
      </label>
    </div>

    <p>Username Orang Tua menggunakan NISN siswa.</p>

    <div className="modal-actions">
      <button type="button" className="secondary" onClick={()=>setParentModal(false)}>
        Batal
      </button>
      <button className="primary" disabled={parentBusy}>
        {parentBusy?'Membuat akun...':'Buat Akun'}
      </button>
    </div>
  </form>
</div>}

{adminImportOpen&&<div className="overlay" onClick={()=>!adminImportBusy&&setAdminImportOpen(false)}>
 <form className="modal" onSubmit={e=>{e.preventDefault();saveAdminStudentImport()}} onClick={e=>e.stopPropagation()}>
  <div className="modal-head">
   <h3>Import Excel Data Siswa</h3>
   <button type="button" className="icon-btn" disabled={adminImportBusy} onClick={()=>setAdminImportOpen(false)}><X/></button>
  </div>

  <p>File akan dimasukkan ke kelas yang dipilih pada Filter kelas. Data siswa lama tidak akan diubah.</p>

  <label>Pilih file Excel (.xlsx atau .xls)
   <input type="file" accept=".xlsx,.xls" onChange={e=>e.target.files?.[0]&&readAdminStudentExcel(e.target.files[0])}/>
  </label>

  {adminImportFile&&<p>File: <strong>{adminImportFile}</strong></p>}
  {adminImportRows.length>0&&<p>Jumlah data terbaca: <strong>{adminImportRows.length} siswa</strong></p>}

  {adminImportIssues.length>0&&<div className="notice">
   <strong>Periksa data berikut:</strong>
   {adminImportIssues.map((issue,i)=><p key={i}>{issue}</p>)}
  </div>}

  {adminImportRows.length>0&&<div className="table-wrap">
   <table>
    <thead><tr><th>NIS</th><th>NISN</th><th>Nama</th><th>Jenis Kelamin</th></tr></thead>
    <tbody>
     {adminImportRows.slice(0,10).map((r,i)=><tr key={i}>
      <td>{r.nis||'-'}</td><td>{r.nisn||'-'}</td><td>{r.name}</td><td>{r.gender||'-'}</td>
     </tr>)}
    </tbody>
   </table>
   {adminImportRows.length>10&&<p>Menampilkan 10 dari {adminImportRows.length} siswa.</p>}
  </div>}

  <div className="modal-actions">
   <button type="button" className="secondary" disabled={adminImportBusy} onClick={()=>setAdminImportOpen(false)}>Batal</button>
   <button className="primary" disabled={adminImportBusy||!adminImportRows.length||adminImportIssues.length>0}>
    {adminImportBusy?'Mengimpor...':'Simpan siswa'}
   </button>
  </div>
 </form>
</div>}

 </div>
}

function Dashboard({students,settings,setPage}){const [att,setAtt]=useState([]);useEffect(()=>{supabase.from('attendance').select('status').then(({data})=>setAtt(data||[]))},[]);const counts=['Hadir','Sakit','Izin','Alpa'].map(s=>({name:s,count:att.filter(a=>a.status===s).length}));return <><section className="welcome"><div><span className="eyebrow light">RINGKASAN KELAS</span><h1>Selamat datang, Wali Kelas</h1><p>{settings.school_name} · Kelas {settings.class_name} · Tahun {settings.school_year}</p></div><div className="welcome-icon"><School size={42}/></div></section><div className="stat-grid"><Stat icon={Users} label="Total siswa" value={students.length}/><Stat icon={HeartPulse} label="Laki-laki" value={students.filter(s=>s.gender==='Laki-laki').length}/><Stat icon={Users} label="Perempuan" value={students.filter(s=>s.gender==='Perempuan').length}/><Stat icon={ClipboardCheck} label="Total catatan absensi" value={att.length}/></div><div className="dashboard-grid"><section className="panel"><div className="panel-title"><h3>Ringkasan Kehadiran</h3><span className="muted">Seluruh data absensi</span></div>{counts.map(c=><div className="attendance-line"><span>{c.name}</span><div className="progress"><i style={{width:`${att.length?c.count/att.length*100:0}%`}}/></div><b>{c.count}</b></div>)}<button className="link-btn" onClick={()=>setPage('attendance')}>Kelola absensi →</button></section><section className="panel"><h3>Akses cepat</h3><div className="quick-grid">{[['Data Siswa',Users,'students'],['Absensi',ClipboardCheck,'attendance'],['Rekap Nilai',GraduationCap,'grades'],['Jadwal',CalendarDays,'schedule']].map(([t,I,p])=><button className="quick" onClick={()=>setPage(p)}><I/><span>{t}</span></button>)}</div></section></div></>}
function Stat({icon:Icon,label,value}){return <div className="stat-card"><div className="stat-icon"><Icon size={19}/></div><span>{label}</span><strong>{value}</strong></div>}
function Reports({students,settings}){
 const localDate=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const today=localDate(new Date()), yearStart=`${String(settings.school_year||'2026/2027').slice(0,4)}-07-01`;
 const [selected,setSelected]=useState('all'),[from,setFrom]=useState(yearStart),[to,setTo]=useState(today),[semester,setSemester]=useState(settings.semester||'Ganjil');
 const [data,setData]=useState({attendance:[],notes:[],discipline:[],achievements:[],grades:[]}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [signed,setSigned]=useState({});
 const bucket='achievement-documents';
 useEffect(()=>{load()},[from,to]);
 async function load(){
  setBusy(true);setError('');
  const specs=[
   ['attendance','attendance','attendance_date'],
   ['notes','student_notes','note_date'],
   ['discipline','discipline','event_date'],
   ['achievements','achievements','event_date']
  ];
  try{
   const results=await Promise.all(specs.map(async ([key,table,col])=>{
    const q=supabase.from(table).select('*').gte(col,from).lte(col,to).order(col,{ascending:false});
    const {data,error}=await q;if(error)throw error;return [key,data||[]];
   }));
   const gradeResult=await supabase.from('grades').select('*');
   if(gradeResult.error)throw gradeResult.error;
   const next={...Object.fromEntries(results),grades:gradeResult.data||[]};
   setData(next);
   const paths=[...new Set(next.achievements.flatMap(r=>[r.photo_path,r.certificate_path]).filter(Boolean))];
   if(paths.length){const {data:urls}=await supabase.storage.from(bucket).createSignedUrls(paths,3600);const map={};(urls||[]).forEach(x=>{if(x.path&&x.signedUrl)map[x.path]=x.signedUrl});setSigned(map)}else setSigned({});
  }catch(e){setError(e.message||'Gagal memuat data laporan.')}
  finally{setBusy(false)}
 }
 const chosen=selected==='all'?students:students.filter(s=>s.id===selected);
 const ids=new Set(chosen.map(s=>s.id));
 const rows={attendance:data.attendance.filter(r=>ids.has(r.student_id)),notes:data.notes.filter(r=>ids.has(r.student_id)),discipline:data.discipline.filter(r=>ids.has(r.student_id)),achievements:data.achievements.filter(r=>ids.has(r.student_id)),grades:data.grades.filter(r=>ids.has(r.student_id)&&(!semester||r.semester===semester||String(r.semester)===(semester==='Ganjil'?'1':'2')))};
 const studentName=id=>students.find(s=>s.id===id)?.name||'Siswa';
 const count=(arr,status)=>arr.filter(x=>x.status===status).length;
 const avg=arr=>arr.length?(arr.reduce((n,x)=>n+Number(x.score||0),0)/arr.length).toFixed(2):'—';
 const summary=s=>{const a=rows.attendance.filter(x=>x.student_id===s.id),n=rows.notes.filter(x=>x.student_id===s.id),d=rows.discipline.filter(x=>x.student_id===s.id),p=rows.achievements.filter(x=>x.student_id===s.id),g=rows.grades.filter(x=>x.student_id===s.id);return {a,n,d,p,g,hadir:count(a,'Hadir'),sakit:count(a,'Sakit'),izin:count(a,'Izin'),alpa:count(a,'Alpa'),avg:avg(g)}};
 function exportExcel(){
  const wb=XLSX.utils.book_new();
  const add=(name,arr,fields)=>{const mapped=arr.map(r=>Object.fromEntries(fields.map(([k,l])=>[l,k==='student_id'?studentName(r[k]):(r[k]??'')])));XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(mapped.length?mapped:[Object.fromEntries(fields.map(([,l])=>[l,'']))]),name)};
  add('Ringkasan',chosen.map(s=>({student_id:s.id,...summary(s)})).map(x=>({student_id:x.student_id,hadir:x.hadir,sakit:x.sakit,izin:x.izin,alpa:x.alpa,catatan:x.n.length,pelanggaran:x.d.filter(y=>y.type==='Pelanggaran').length,pembinaan:x.d.filter(y=>y.type==='Pembinaan').length,prestasi:x.p.length,jumlah_nilai:x.g.length,rata_rata:x.avg})),[['student_id','Nama siswa'],['hadir','Hadir'],['sakit','Sakit'],['izin','Izin'],['alpa','Alpa'],['catatan','Catatan perkembangan'],['pelanggaran','Pelanggaran'],['pembinaan','Pembinaan'],['prestasi','Prestasi'],['jumlah_nilai','Jumlah nilai'],['rata_rata','Rata-rata nilai']]);
  add('Absensi',rows.attendance,[['student_id','Siswa'],['attendance_date','Tanggal'],['status','Status'],['note','Keterangan']]);
  add('Perkembangan',rows.notes,[['student_id','Siswa'],['note_date','Tanggal'],['category','Kategori'],['note','Catatan']]);
  add('Pelanggaran',rows.discipline,[['student_id','Siswa'],['event_date','Tanggal'],['type','Jenis'],['category','Kategori'],['severity','Tingkat'],['description','Uraian'],['action_taken','Tindak lanjut'],['status','Status'],['follow_up_date','Tanggal tindak lanjut']]);
  add('Prestasi',rows.achievements,[['student_id','Siswa'],['event_date','Tanggal'],['achievement','Prestasi'],['category','Kategori'],['level','Tingkat'],['organizer','Penyelenggara'],['description','Keterangan']]);
  add('Nilai',rows.grades,[['student_id','Siswa'],['subject','Mata pelajaran'],['semester','Semester'],['score','Nilai'],['notes','Keterangan']]);
  XLSX.writeFile(wb,`laporan-siswa-${selected==='all'?'seluruh-kelas':(chosen[0]?.nis||'siswa')}.xlsx`);
 }
 function exportPdf(){
  const doc=new jsPDF();let first=true;
  chosen.forEach(s=>{
   if(!first)doc.addPage();first=false;let y=16;
   doc.setFontSize(15);doc.text(settings.school_name||'Laporan Siswa',14,y);y+=8;
   doc.setFontSize(10);doc.text(`LAPORAN PERKEMBANGAN SISWA · ${settings.class_name||''} · ${settings.school_year||''}`,14,y);y+=7;
   doc.text(`Nama: ${s.name}   NIS: ${s.nis||'—'}   NISN: ${s.nisn||'—'}`,14,y);y+=6;
   doc.text(`Periode: ${from} s.d. ${to}   Semester nilai: ${semester}`,14,y);y+=5;
   const x=summary(s);
   doc.setFontSize(11);doc.text('Ringkasan',14,y);y+=2;
   autoTable(doc,{startY:y,head:[['Hadir','Sakit','Izin','Alpa','Catatan','Pelanggaran','Pembinaan','Prestasi','Rata-rata']],body:[[x.hadir,x.sakit,x.izin,x.alpa,x.n.length,x.d.filter(v=>v.type==='Pelanggaran').length,x.d.filter(v=>v.type==='Pembinaan').length,x.p.length,x.avg]],theme:'grid',styles:{fontSize:8}});
   y=doc.lastAutoTable.finalY+7;
   const section=(title,head,body)=>{if(y>255){doc.addPage();y=16}doc.setFontSize(11);doc.text(title,14,y);autoTable(doc,{startY:y+2,head:[head],body:body.length?body:[['Tidak ada data']],theme:'striped',styles:{fontSize:8,cellPadding:2},headStyles:{fontSize:8}});y=doc.lastAutoTable.finalY+7};
   section('Absensi',['Tanggal','Status','Keterangan'],x.a.map(v=>[v.attendance_date,v.status,v.note||'—']));
   section('Catatan perkembangan',['Tanggal','Kategori','Catatan'],x.n.map(v=>[v.note_date,v.category||'—',v.note||'—']));
   section('Pelanggaran & pembinaan',['Tanggal','Jenis','Tingkat','Uraian','Tindak lanjut','Status'],x.d.map(v=>[v.event_date,v.type,v.severity||'—',v.description||'—',v.action_taken||'—',v.status||'—']));
   section('Prestasi',['Tanggal','Prestasi','Kategori','Tingkat','Penyelenggara'],x.p.map(v=>[v.event_date||'—',v.achievement,v.category||'—',v.level||'—',v.organizer||'—']));
   section('Nilai',['Mata pelajaran','Semester','Nilai','Keterangan'],x.g.map(v=>[v.subject,v.semester||'—',v.score,v.notes||'—']));
  });
  doc.save(`laporan-siswa-${selected==='all'?'seluruh-kelas':(chosen[0]?.nis||'siswa')}.pdf`);
 }
 return <div className="report-layout">
  <section className="panel">
   <div className="panel-title"><div><h3>Laporan Siswa Terpadu</h3><p className="muted">Laporan mencakup absensi, perkembangan, pelanggaran/pembinaan, prestasi, dan nilai.</p></div><div className="toolbar-actions"><button className="secondary" onClick={exportExcel} disabled={busy||!chosen.length}><FileSpreadsheet size={16}/> Excel</button><button className="primary" onClick={exportPdf} disabled={busy||!chosen.length}><Download size={16}/> Cetak PDF</button></div></div>
   <div className="form-grid">
    <label>Ruang lingkup<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">Seluruh siswa</option>{students.filter(s=>s.is_active!==false).map(s=><option key={s.id} value={s.id}>{s.name} ({s.nis||'Tanpa NIS'})</option>)}</select></label>
    <label>Semester nilai<select value={semester} onChange={e=>setSemester(e.target.value)}><option>Ganjil</option><option>Genap</option></select></label>
    <label>Dari tanggal<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>Sampai tanggal<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   </div>
   {error&&<p className="error">{error}</p>}{busy&&<p className="muted">Memuat data laporan...</p>}
   <div className="stat-grid">
    <Stat icon={ClipboardCheck} label="Data absensi" value={rows.attendance.length}/><Stat icon={BookOpen} label="Catatan perkembangan" value={rows.notes.length}/><Stat icon={ShieldAlert} label="Pelanggaran" value={rows.discipline.filter(x=>x.type==='Pelanggaran').length}/><Stat icon={Trophy} label="Prestasi" value={rows.achievements.length}/>
   </div>
   <div className="stat-grid"><Stat icon={GraduationCap} label="Entri nilai" value={rows.grades.length}/><Stat icon={Users} label="Siswa dilaporkan" value={chosen.length}/></div>
  </section>
  <section className="panel">
   <h3>Ringkasan per siswa</h3>
   <div className="table-wrap"><table><thead><tr><th>NIS</th><th>Nama siswa</th><th>Hadir</th><th>Sakit</th><th>Izin</th><th>Alpa</th><th>Catatan</th><th>Pelanggaran</th><th>Pembinaan</th><th>Prestasi</th><th>Rata-rata</th></tr></thead><tbody>
   {chosen.map(s=>{const x=summary(s);return <tr key={s.id}><td>{s.nis||'—'}</td><td>{s.name}</td><td>{x.hadir}</td><td>{x.sakit}</td><td>{x.izin}</td><td>{x.alpa}</td><td>{x.n.length}</td><td>{x.d.filter(v=>v.type==='Pelanggaran').length}</td><td>{x.d.filter(v=>v.type==='Pembinaan').length}</td><td>{x.p.length}</td><td>{x.avg}</td></tr>})}
   </tbody></table>{!chosen.length&&<div className="empty">Belum ada data siswa.</div>}</div>
  </section>
  {chosen.map(s=>{const x=summary(s);return <section className="panel" key={s.id}>
   <div className="student-summary"><b>{s.name}</b><span>NIS: {s.nis||'—'} · NISN: {s.nisn||'—'} · Kelas {settings.class_name||'—'}</span><span>{settings.school_name} · Tahun ajaran {settings.school_year}</span><span>Alamat: {s.address||'—'} · Orang tua: {s.parent_name||'—'} · Telepon: {s.parent_phone||'—'}</span></div>
   <h3>Absensi</h3><p className="muted">Hadir {x.hadir} · Sakit {x.sakit} · Izin {x.izin} · Alpa {x.alpa}</p>
   <div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>{x.a.map(v=><tr key={v.id}><td>{v.attendance_date}</td><td>{v.status}</td><td>{v.note||'—'}</td></tr>)}</tbody></table>{!x.a.length&&<div className="empty">Tidak ada data absensi pada periode ini.</div>}</div>
   <h3>Catatan perkembangan</h3><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Kategori</th><th>Catatan</th></tr></thead><tbody>{x.n.map(v=><tr key={v.id}><td>{v.note_date}</td><td>{v.category||'—'}</td><td>{v.note}</td></tr>)}</tbody></table>{!x.n.length&&<div className="empty">Tidak ada catatan pada periode ini.</div>}</div>
   <h3>Pelanggaran & pembinaan</h3><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Kategori</th><th>Tingkat</th><th>Uraian</th><th>Tindak lanjut</th><th>Status</th></tr></thead><tbody>{x.d.map(v=><tr key={v.id}><td>{v.event_date}</td><td>{v.type}</td><td>{v.category||'—'}</td><td>{v.severity||'—'}</td><td>{v.description||'—'}</td><td>{v.action_taken||'—'}</td><td>{v.status||'—'}</td></tr>)}</tbody></table>{!x.d.length&&<div className="empty">Tidak ada catatan pelanggaran/pembinaan.</div>}</div>
   <h3>Prestasi</h3><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Prestasi</th><th>Kategori</th><th>Tingkat</th><th>Penyelenggara</th><th>Dokumentasi</th></tr></thead><tbody>{x.p.map(v=><tr key={v.id}><td>{v.event_date||'—'}</td><td>{v.achievement}</td><td>{v.category||'—'}</td><td>{v.level||'—'}</td><td>{v.organizer||'—'}</td><td>{signed[v.photo_path]?<a href={signed[v.photo_path]} target="_blank" rel="noreferrer">Foto</a>:'—'} {signed[v.certificate_path]?<a href={signed[v.certificate_path]} target="_blank" rel="noreferrer">Sertifikat</a>:''}</td></tr>)}</tbody></table>{!x.p.length&&<div className="empty">Tidak ada prestasi pada periode ini.</div>}</div>
   <h3>Nilai ({semester})</h3><p className="muted">Rata-rata nilai: <b>{x.avg}</b></p><div className="table-wrap"><table><thead><tr><th>Mata pelajaran</th><th>Semester</th><th>Nilai</th><th>Keterangan</th></tr></thead><tbody>{x.g.map(v=><tr key={v.id}><td>{v.subject}</td><td>{v.semester||'—'}</td><td>{v.score}</td><td>{v.notes||'—'}</td></tr>)}</tbody></table>{!x.g.length&&<div className="empty">Tidak ada nilai untuk semester ini.</div>}</div>
  </section>})}
 </div>
}
export default App;