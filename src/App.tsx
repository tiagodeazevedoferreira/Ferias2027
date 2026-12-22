import { useEffect, useState, type FormEvent } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { collection, doc, onSnapshot, setDoc, deleteDoc, serverTimestamp, query, orderBy, writeBatch } from 'firebase/firestore'
import { auth, db, firebaseConfigured, TRIP_ID } from './firebase'
import { INITIAL_DAYS, DESTINATIONS, type DayPlan } from './itinerary'
import { MapPin, CalendarDays, Wallet, Compass, LogOut, Wifi, WifiOff, Plus, Check, ExternalLink, Search, CloudSun, Pencil, Trash2, X, Save, Plane, Waves, ChevronDown, Luggage } from 'lucide-react'

type Expense = { id:string; title:string; amount:number; category:string; date:string; note?:string; paid:boolean }
type Proposal = { id:string; dayId:string; title:string; reason:string; status:'pending'|'approved'|'rejected'; createdAt?:unknown }
type Visit = { id:string; visited:boolean; updatedAt?:unknown }
const CATEGORIES = ['Alimentação','Passeios','Balsas','Estacionamento','Combustível','Compras','Outros']
const PACKING_GROUPS = [
  { title:'Roupas — adultos', items:[['Camisetas e regatas','6 por adulto'],['Bermudas e shorts','4 por adulto'],['Roupas íntimas','9 por adulto'],['Meias','3 por adulto'],['Roupas de banho','3 por adulto'],['Pijamas','2 por adulto'],['Roupas para sair à noite','2 por adulto'],['Calça leve','1 por adulto'],['Blusa fina','1 por adulto']] },
  { title:'Roupas — criança', items:[['Camisetas e regatas','7'],['Bermudas e shorts','5'],['Roupas íntimas','9'],['Meias','4'],['Roupas de banho','3'],['Pijamas','2'],['Roupas para sair à noite','2'],['Calça leve','1'],['Blusa fina','1']] },
  { title:'Calçados e praia', items:[['Chinelo','1 por pessoa'],['Tênis confortável','1 por pessoa'],['Sandália adicional','Opcional'],['Bolsa de praia','1'],['Toalhas de secagem rápida','Se o hotel não fornecer'],['Sacos para roupas molhadas','2 a 3'],['Garrafas reutilizáveis','1 por pessoa']] },
  { title:'Proteção, higiene e saúde', items:[['Protetor solar corporal e facial','Conforme necessidade'],['Bonés ou chapéus','1 por pessoa'],['Óculos de sol','1 por pessoa'],['Protetor labial','1'],['Escovas e pastas de dentes','1 conjunto por pessoa'],['Shampoo e condicionador','Frascos pequenos'],['Desodorantes','1 por adulto'],['Repelente','1'],['Medicamentos de uso habitual','Conforme necessidade'],['Itens de higiene pessoal','Necessário']] },
  { title:'Documentos e eletrônicos', items:[['Documentos de identificação dos três','Conferir validade'],['Cartões de embarque','3 passageiros'],['Comprovante da hospedagem','1'],['CNH para retirada do carro','1'],['Cartões bancários e dinheiro','Conferir'],['Celulares e carregadores','1 por pessoa'],['Power bank','1'],['Fones de ouvido','Conforme necessidade']] }
]
const TRIP_REF = { hotel:'Portobello Park Hotel, Taperapuã, Porto Seguro, BA', centro:'Centro de Porto Seguro, BA', passarela:'Passarela do Descobrimento, Porto Seguro, BA' }
const money = (n:number) => n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const dateToday = () => new Date().toISOString().slice(0,10)

export default function App() {
  const [user,setUser] = useState<User|null>(null)
  const [authLoading,setAuthLoading] = useState(true)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [authError,setAuthError] = useState('')
  const [tab,setTab] = useState<'roteiro'|'pendentes'|'distancias'|'financeiro'|'ajustes'|'malas'>('roteiro')
  const [days,setDays] = useState<DayPlan[]>(INITIAL_DAYS)
  const [visits,setVisits] = useState<Record<string,boolean>>({})
  const [expenses,setExpenses] = useState<Expense[]>([])
  const [proposals,setProposals] = useState<Proposal[]>([])
  const [packing,setPacking] = useState<Record<string,boolean>>({})
  const [origin,setOrigin] = useState<keyof typeof TRIP_REF>('hotel')
  const [online,setOnline] = useState(navigator.onLine)
  const [editDay,setEditDay] = useState<DayPlan|null>(null)
  const [expenseOpen,setExpenseOpen] = useState(false)
  const [proposalOpen,setProposalOpen] = useState(false)
  const [rescheduleItem,setRescheduleItem] = useState<{sourceDayId:string;name:string}|null>(null)
  const [targetDayId,setTargetDayId] = useState('')
  const [expenseForm,setExpenseForm] = useState({title:'',amount:'',category:'Alimentação',date:dateToday(),note:''})
  const [proposalForm,setProposalForm] = useState({dayId:INITIAL_DAYS[0].id,title:'',reason:''})
  const [saving,setSaving] = useState(false)
  const [notice,setNotice] = useState('')

  useEffect(()=> {
    if (!auth) { setAuthLoading(false); return }
    return onAuthStateChanged(auth, u=>{setUser(u);setAuthLoading(false)})
  },[])
  useEffect(()=>{
    const up=()=>setOnline(true), down=()=>setOnline(false)
    window.addEventListener('online',up); window.addEventListener('offline',down)
    return ()=>{window.removeEventListener('online',up);window.removeEventListener('offline',down)}
  },[])
  useEffect(()=>{
    if (!user || !db) return
    const firestore = db
    const root = doc(firestore,'trips',TRIP_ID)
    const stopRoot = onSnapshot(root, snap=>{
      if (!snap.exists()) setDoc(root,{name:'Porto Seguro 2027',startDate:'2027-01-06',endDate:'2027-01-14',createdAt:serverTimestamp()},{merge:true}).catch(()=>{})
    })
    const stopDays = onSnapshot(collection(firestore,'trips',TRIP_ID,'days'), snap=>{
      if (snap.empty) {
        INITIAL_DAYS.forEach(day=>setDoc(doc(firestore,'trips',TRIP_ID,'days',day.id),{...day,revision:1,updatedBy:user.email,updatedAt:serverTimestamp()},{merge:true}).catch(()=>{}))
      } else {
        const incoming=snap.docs.map(d=>({ ...d.data(), id:d.id } as DayPlan))
        setDays([...INITIAL_DAYS.map(d=>incoming.find(x=>x.id===d.id)||d),...incoming.filter(x=>!INITIAL_DAYS.some(d=>d.id===x.id))])
      }
    })
    const stopVisits = onSnapshot(collection(firestore,'trips',TRIP_ID,'visits'), snap=>{
      const next:Record<string,boolean>={}
      snap.docs.forEach(d=>next[d.id]=Boolean(d.data().visited))
      setVisits(next)
    })
    const stopExpenses = onSnapshot(query(collection(firestore,'trips',TRIP_ID,'expenses'),orderBy('date','desc')),snap=>{
      setExpenses(snap.docs.map(d=>({id:d.id,...d.data()} as Expense)))
    })
    const stopProposals = onSnapshot(collection(firestore,'trips',TRIP_ID,'proposals'),snap=>{
      setProposals(snap.docs.map(d=>({id:d.id,...d.data()} as Proposal)).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))))
    })
    const stopPacking = onSnapshot(collection(firestore,'trips',TRIP_ID,'packing'),snap=>{
      const next:Record<string,boolean>={}
      snap.docs.forEach(d=>next[d.id]=Boolean(d.data().checked))
      setPacking(next)
    })
    return ()=>{stopRoot();stopDays();stopVisits();stopExpenses();stopProposals();stopPacking()}
  },[user])

  const completed = Object.values(visits).filter(Boolean).length
  const total = days.reduce((n,d)=>n+d.destinations.length,0)
  const spend = expenses.reduce((n,e)=>n+Number(e.amount||0),0)
  const paidExpenses = expenses.filter(e=>e.paid).reduce((n,e)=>n+Number(e.amount||0),0)
  const remaining = Math.max(0,1420-spend)
  const approvedCount = proposals.filter(p=>p.status==='approved').length
  const pendingItems = days.flatMap(day=>day.destinations.filter(name=>{
    const id=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
    return !visits[id]
  }).map(name=>({dayId:day.id,dayDate:day.date,dayTitle:day.title,name})))
  const today = '2027-01-06'

  async function togglePacking(id:string) {
    if(!db) return
    const checked=!(packing[id]||false)
    try { await setDoc(doc(db,'trips',TRIP_ID,'packing',id),{checked,updatedBy:user?.email,updatedAt:serverTimestamp()},{merge:true}) }
    catch { setNotice('Não foi possível salvar este item. Verifique a conexão e tente novamente.') }
  }
  async function login(e:FormEvent) {
    e.preventDefault(); setAuthError('')
    if (!auth) return
    try { await signInWithEmailAndPassword(auth,email.trim(),password) }
    catch { setAuthError('Não foi possível entrar. Confira e-mail e senha e verifique se o domínio está autorizado no Firebase Authentication.') }
  }
  async function toggleVisit(name:string) {
    if(!db) return
    const id=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
    const was=visits[id]||false
    try { await setDoc(doc(db,'trips',TRIP_ID,'visits',id),{name,visited:!was,updatedBy:user?.email,updatedAt:serverTimestamp()},{merge:true}) }
    catch { setNotice('Não foi possível salvar a visita. A alteração será sincronizada quando houver conexão, se o Firestore estiver disponível.') }
  }
  async function saveDay() {
    if(!db||!editDay||!user) return
    setSaving(true)
    try {
      await setDoc(doc(db,'trips',TRIP_ID,'days',editDay.id),{...editDay,revision:Date.now(),updatedBy:user.email,updatedAt:serverTimestamp()},{merge:true})
      setDays(old=>old.map(d=>d.id===editDay.id?editDay:d));setEditDay(null);setNotice('Roteiro atualizado.')
    } catch { setNotice('Não foi possível salvar agora. Verifique a conexão e tente novamente.') }
    finally {setSaving(false)}
  }
  function openReschedule(sourceDayId:string,name:string) {
    setRescheduleItem({sourceDayId,name})
    setTargetDayId(days.find(d=>d.id!==sourceDayId)?.id||'')
  }
  function closeReschedule() {
    setRescheduleItem(null)
    setTargetDayId('')
  }
  function moveDestination() {
    if(!db||!user||!rescheduleItem||!targetDayId) return
    const source=days.find(d=>d.id===rescheduleItem.sourceDayId)
    const target=days.find(d=>d.id===targetDayId)
    if(!source||!target||source.id===target.id) return
    const nextSource={...source,destinations:source.destinations.filter(name=>name!==rescheduleItem.name)}
    const nextTarget={...target,destinations:target.destinations.includes(rescheduleItem.name)?target.destinations:[...target.destinations,rescheduleItem.name]}
    const batch=writeBatch(db)
    for(const day of [nextSource,nextTarget]) batch.set(doc(db,'trips',TRIP_ID,'days',day.id),{...day,revision:Date.now(),updatedBy:user.email,updatedAt:serverTimestamp()},{merge:true})
    setDays(old=>old.map(day=>day.id===nextSource.id?nextSource:day.id===nextTarget.id?nextTarget:day))
    setRescheduleItem(null)
    setNotice('Passeio transferido para '+target.date+'.')
    batch.commit().catch(()=>setNotice('A alteração foi aplicada nesta tela, mas não foi possível confirmar a sincronização. Verifique a conexão.'))
  }
  async function saveExpense(e:FormEvent) {
    e.preventDefault(); if(!db||!user||!expenseForm.title||!expenseForm.amount) return
    setSaving(true)
    try {
      const id=crypto.randomUUID()
      await setDoc(doc(db,'trips',TRIP_ID,'expenses',id),{...expenseForm,amount:Number(expenseForm.amount.replace(',','.')),paid:false,createdBy:user.email,createdAt:serverTimestamp()})
      setExpenseOpen(false);setExpenseForm({title:'',amount:'',category:'Alimentação',date:dateToday(),note:''});setNotice('Despesa registrada.')
    } catch {setNotice('Não foi possível registrar a despesa.')}
    finally {setSaving(false)}
  }
  async function removeExpense(id:string) { if(db && confirm('Excluir esta despesa?')) await deleteDoc(doc(db,'trips',TRIP_ID,'expenses',id)) }
  async function markPaid(exp:Expense) { if(db) await setDoc(doc(db,'trips',TRIP_ID,'expenses',exp.id),{paid:!exp.paid},{merge:true}) }
  async function saveProposal(e:FormEvent) {
    e.preventDefault(); if(!db||!user||!proposalForm.title) return
    const id=crypto.randomUUID()
    await setDoc(doc(db,'trips',TRIP_ID,'proposals',id),{...proposalForm,status:'pending',createdBy:user.email,createdAt:new Date().toISOString()})
    setProposalOpen(false);setProposalForm({dayId:INITIAL_DAYS[0].id,title:'',reason:''});setNotice('Alternativa registrada para avaliação.')
  }
  async function decideProposal(p:Proposal, approve:boolean) {
    if(!db) return
    if(approve) {
      const day=days.find(d=>d.id===p.dayId)
      if(day) await setDoc(doc(db,'trips',TRIP_ID,'days',day.id),{...day,title:p.title,summary:p.reason||day.summary,revision:Date.now(),updatedBy:user?.email,updatedAt:serverTimestamp()},{merge:true})
    }
    await setDoc(doc(db,'trips',TRIP_ID,'proposals',p.id),{status:approve?'approved':'rejected',decidedBy:user?.email,decidedAt:serverTimestamp()},{merge:true})
  }
  function searchWeb(queryText:string) {
    window.open('https://www.google.com/search?q='+encodeURIComponent(queryText),'_blank','noopener,noreferrer')
  }
  function mapsUrl(destination:string) {
    const dest=encodeURIComponent(destination)
    const from=encodeURIComponent(TRIP_REF[origin])
    return 'https://www.google.com/maps/dir/?api=1&origin='+from+'&destination='+dest+'&travelmode=driving'
  }

  if(authLoading) return <div className="loading">Preparando sua viagem…</div>
  if(!firebaseConfigured) return <div className="setup"><div className="brand-mark"><Waves/></div><h1>Férias 2027</h1><p>O aplicativo já está no GitHub. Falta conectar as configurações do Firebase para liberar o acesso.</p><p>Configure as variáveis <code>VITE_FIREBASE_*</code> no ambiente de publicação ou crie o arquivo <code>.env.local</code> para desenvolvimento.</p></div>
  if(!user) return <main className="login-wrap"><section className="login-card"><div className="brand-mark"><Waves/></div><p className="eyebrow">06—14 JAN 2027 · PORTO SEGURO</p><h1>As férias começam aqui.</h1><p className="muted">Entre com o e-mail e a senha cadastrados no Firebase.</p><form onSubmit={login}><label>E-mail<input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Senha<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{authError&&<p className="error">{authError}</p>}<button className="primary full">Entrar na viagem</button></form><small>O acesso é restrito aos dois usuários autorizados.</small></section></main>

  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-mark small"><Waves/></div><div><strong>Férias 2027</strong><span>Porto Seguro · 06 a 14 jan</span></div></div><div className="top-actions"><span className={online?'connection':'connection offline'}>{online?<Wifi size={15}/>:<WifiOff size={15}/>} {online?'Conectado':'Offline'}</span><button className="icon-btn" title="Sair" onClick={()=>auth&&signOut(auth)}><LogOut size={18}/></button></div></header>
    <section className="hero"><div><p className="eyebrow">VIAGEM EM FAMÍLIA · 8 NOITES</p><h1>Porto Seguro,<br/><em>do norte ao sul.</em></h1><p>Um roteiro leve, praia boa e tudo organizado em um só lugar.</p></div><div className="hero-art"><span>☀</span><div className="sunset-wave"/></div></section>
    <section className="stats"><div><span>Destinos visitados</span><strong>{completed}</strong><small>de {total} paradas</small></div><div><span>Despesas lançadas</span><strong>{money(spend)}</strong><small>de R$ 1.420 estimados</small></div><div><span>Dias de viagem</span><strong>9</strong><small>06 a 14 de janeiro</small></div></section>
    <nav className="tabs">
      <button className={tab==='roteiro'?'active':''} onClick={()=>setTab('roteiro')}><CalendarDays/>Roteiro</button>
      <button className={tab==='pendentes'?'active':''} onClick={()=>setTab('pendentes')}><Check/>Pendentes{pendingItems.length>0&&<span className="tab-count">{pendingItems.length}</span>}</button>
      <button className={tab==='distancias'?'active':''} onClick={()=>setTab('distancias')}><MapPin/>Distâncias</button>
      <button className={tab==='financeiro'?'active':''} onClick={()=>setTab('financeiro')}><Wallet/>Financeiro</button>
      <button className={tab==='ajustes'?'active':''} onClick={()=>setTab('ajustes')}><Compass/>Alternativas</button>
      <button className={tab==='malas'?'active':''} onClick={()=>setTab('malas')}><Luggage/>Malas</button>
    </nav>
    <main className="content">
      {rescheduleItem ? <section className="reschedule-page"><div className="section-heading"><div><p className="eyebrow">AJUSTE DO ROTEIRO</p><h2>Remanejar passeio</h2></div><CalendarDays className="section-icon"/></div><div className="reschedule-card"><div className="reschedule-summary"><strong>{rescheduleItem.name}</strong><span>Atualmente previsto para {days.find(d=>d.id===rescheduleItem.sourceDayId)?.date} · {days.find(d=>d.id===rescheduleItem.sourceDayId)?.title}</span></div><label>Escolha a nova data<select value={targetDayId} onChange={e=>setTargetDayId(e.target.value)} required>{days.filter(d=>d.id!==rescheduleItem.sourceDayId).map(d=><option value={d.id} key={d.id}>{d.date} · {d.weekday} · {d.title}</option>)}</select></label><p className="reschedule-help">Ao confirmar, o passeio será retirado do dia original e incluído no dia escolhido. A alteração será compartilhada com o outro viajante.</p><div className="reschedule-actions"><button className="secondary" onClick={closeReschedule}>Voltar ao roteiro</button><button className="primary" onClick={moveDestination} disabled={!targetDayId}><CalendarDays size={16}/> Confirmar transferência</button></div></div></section> : <>
      {tab==='roteiro'&&<section><div className="section-heading"><div><p className="eyebrow">PLANEJAMENTO DIA A DIA</p><h2>Seu roteiro</h2></div><span className="pill">9 dias</span></div><div className="day-list">{days.map((day,i)=><article className="day-card" key={day.id}><div className="date-block"><strong>{day.date}</strong><span>{day.weekday}</span></div><div className="day-main"><div className="day-title-row"><div><span className="day-index">DIA {i+1}</span><h3>{day.title}</h3></div><button className="icon-btn" title="Editar dia" onClick={()=>setEditDay({...day,destinations:[...day.destinations],optional:[...(day.optional||[])]})}><Pencil size={16}/></button></div><p>{day.summary}</p><div className="priority">{day.priority}</div>{day.notes&&<details><summary>Observações importantes <ChevronDown size={14}/></summary><p>{day.notes}</p>{day.optional?.map(o=><p className="optional" key={o}>Plano alternativo: {o}</p>)}</details>}<div className="destination-list">{day.destinations.map(name=>{const id=name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');const done=visits[id]||false;return <button key={id} className={'destination '+(done?'visited':'')} onClick={()=>toggleVisit(name)}><span className="check">{done?<Check size={13}/>:null}</span>{name}</button>})}</div></div></article>)}</div></section>}
      {tab==='pendentes'&&<section><div className="section-heading"><div><p className="eyebrow">ACOMPANHAMENTO DO ROTEIRO</p><h2>Passeios pendentes</h2></div><span className="pill">{pendingItems.length} {pendingItems.length===1?'pendente':'pendentes'}</span></div><p className="muted pending-intro">Aqui ficam os destinos que ainda não foram marcados como visitados. Você pode transferir qualquer um para outro dia da viagem.</p>{pendingItems.length===0?<div className="empty"><Check/><p>Todos os destinos do roteiro estão marcados como visitados.</p></div>:<div className="pending-panel"><div className="pending-list">{pendingItems.map((item,index)=><div className="pending-item" key={item.dayId+'-'+item.name+'-'+index}><div><strong>{item.name}</strong><span>Previsto para {item.dayDate} · {item.dayTitle}</span></div><button className="secondary" onClick={()=>openReschedule(item.dayId,item.name)}>Remanejar</button></div>)}</div></div>}</section>}
      {tab==='distancias'&&<section><div className="section-heading"><div><p className="eyebrow">DESLOCAMENTOS</p><h2>Distâncias e rotas</h2></div><MapPin className="section-icon"/></div><div className="origin-card"><label>Ponto de referência<select value={origin} onChange={e=>setOrigin(e.target.value as keyof typeof TRIP_REF)}><option value="hotel">Portobello Park Hotel · Taperapuã</option><option value="centro">Centro de Porto Seguro</option><option value="passarela">Passarela do Descobrimento</option></select></label><p>Os tempos abaixo são referências do planejamento a partir de Taperapuã. Para outro ponto de partida, abra a rota no Google Maps para consultar o trajeto atualizado.</p></div><div className="destination-grid">{DESTINATIONS.map(d=><article className="place-card" key={d.id}><div className="place-top"><span>{d.area}</span><strong>{d.distance}</strong></div><h3>{d.name}</h3><p>Tempo de referência: {d.duration}</p><a href={mapsUrl(d.address)} target="_blank" rel="noreferrer">Ver rota <ExternalLink size={14}/></a></article>)}</div><div className="map-note"><MapPin/><div><strong>Mapa geral da viagem</strong><p>Abra o mapa com os destinos principais do roteiro.</p><a href="https://www.google.com/maps/search/?api=1&query=Porto+Seguro+Praias+Porto+Seguro+BA" target="_blank" rel="noreferrer">Abrir mapa no Google Maps <ExternalLink size={14}/></a></div></div></section>}
      {tab==='financeiro'&&<section><div className="section-heading"><div><p className="eyebrow">ORÇAMENTO DA VIAGEM</p><h2>Controle financeiro</h2></div><button className="primary" onClick={()=>setExpenseOpen(true)}><Plus size={17}/> Lançar gasto</button></div><div className="budget-card"><div className="budget-top"><span>Orçamento de referência</span><strong>R$ 1.080–1.420</strong></div><div className="budget-bar"><i style={{width:Math.min(100,spend/1420*100)+'%'}}/></div><div className="budget-values"><span>Gasto: <b>{money(spend)}</b></span><span>Saldo até o teto: <b>{money(remaining)}</b></span></div><p>Estimativa de despesas durante a viagem. Voos, hotel e aluguel do carro já estão pagos e ficam fora deste controle.</p></div><div className="paid-note"><Plane/><div><strong>Já pagos antes da viagem</strong><p>Voos · Portobello Park Hotel com café da manhã · Aluguel do carro (Foco). Não entram no saldo de gastos acompanhados.</p></div></div><div className="budget-breakdown">{CATEGORIES.map(c=><div key={c}><span>{c}</span><strong>{money(expenses.filter(e=>e.category===c).reduce((n,e)=>n+e.amount,0))}</strong></div>)}</div><div className="section-heading compact"><div><p className="eyebrow">MOVIMENTAÇÕES</p><h2>Despesas registradas</h2></div></div>{expenses.length===0?<div className="empty"><Wallet/><p>Nenhuma despesa lançada ainda.</p></div>:<div className="expense-list">{expenses.map(e=><article key={e.id} className="expense-row"><button className={'paid-check '+(e.paid?'checked':'')} onClick={()=>markPaid(e)} title="Marcar como pago">{e.paid?<Check size={14}/>:null}</button><div className="expense-info"><strong>{e.title}</strong><span>{e.category} · {new Date(e.date+'T12:00:00').toLocaleDateString('pt-BR')}</span>{e.note&&<small>{e.note}</small>}</div><strong>{money(e.amount)}</strong><button className="icon-btn danger" onClick={()=>removeExpense(e.id)} title="Excluir"><Trash2 size={15}/></button></article>)}</div>}</section>}
      {tab==='malas'&&<section><div className="section-heading"><div><p className="eyebrow">PREPARAÇÃO DA VIAGEM</p><h2>Checklist das malas</h2></div><Luggage className="section-icon"/></div><div className="packing-intro"><strong>Porto Seguro · 06 a 14 de janeiro de 2027</strong><p>Lista sugerida para 2 adultos e 1 criança, considerando 9 dias de viagem e bagagem compacta. As marcações são compartilhadas entre os dois viajantes.</p></div><div className="packing-progress"><div><span>Itens separados</span><strong>{Object.values(packing).filter(Boolean).length} de {PACKING_GROUPS.reduce((n,g)=>n+g.items.length,0)}</strong></div><div className="packing-bar"><i style={{width:(Object.values(packing).filter(Boolean).length/PACKING_GROUPS.reduce((n,g)=>n+g.items.length,0)*100)+'%'}}/></div><small>{Math.round(Object.values(packing).filter(Boolean).length/PACKING_GROUPS.reduce((n,g)=>n+g.items.length,0)*100)}% concluído</small></div>{PACKING_GROUPS.map((group,index)=><div className="packing-group" key={group.title}><div className="packing-group-head"><h3>{group.title}</h3><span>{group.items.filter((_,i)=>packing['packing-'+index+'-'+i]).length}/{group.items.length}</span></div><div className="packing-items">{group.items.map(([name,quantity],i)=>{const id='packing-'+index+'-'+i;const done=packing[id]||false;return <label className={'packing-item '+(done?'done':'')} key={id}><input type="checkbox" checked={done} onChange={()=>togglePacking(id)}/><span className="packing-item-name">{name}</span><small>{quantity}</small></label>})}</div></div>)}<div className="packing-note"><strong>Antes de fechar as malas</strong><ul><li>Conferir dimensões e peso permitidos pela companhia aérea.</li><li>Separar documentos, medicamentos e uma muda de roupa na mochila.</li><li>Preferir embalagens pequenas para produtos de higiene.</li><li>Toalhas podem ser dispensadas se o hotel fornecer.</li></ul></div></section>}
      {tab==='ajustes'&&<section><div className="section-heading"><div><p className="eyebrow">PLANO FLEXÍVEL</p><h2>Alternativas de roteiro</h2></div><Compass className="section-icon"/></div><div className="research-card"><div className="research-icon"><CloudSun/></div><div><h3>Pesquise antes de trocar</h3><p>Consulte clima, maré, acesso e condições das estradas. A pesquisa abre na internet; a decisão e a alteração continuam com vocês.</p><button className="secondary" onClick={()=>searchWeb('Porto Seguro Bahia previsão do tempo maré janeiro 2027 condições praias acesso estrada de terra') }><Search size={16}/> Pesquisar condições na web <ExternalLink size={14}/></button></div></div><div className="research-links"><button onClick={()=>searchWeb('tábua de marés Porto Seguro janeiro 2027 Marinha')}>Tábua de marés <ExternalLink size={13}/></button><button onClick={()=>searchWeb('previsão do tempo Porto Seguro Bahia próximos dias')}>Previsão do tempo <ExternalLink size={13}/></button><button onClick={()=>searchWeb('condições estrada Praia do Espelho Taípe Porto Seguro')}>Condições de acesso <ExternalLink size={13}/></button></div><div className="section-heading compact"><div><p className="eyebrow">SUGESTÕES</p><h2>Propostas de alteração</h2></div><button className="primary" onClick={()=>setProposalOpen(true)}><Plus size={16}/> Nova proposta</button></div><p className="muted">Registre uma alternativa e o motivo. Ela só altera o roteiro depois que um de vocês aprovar.</p>{proposals.length===0?<div className="empty"><Compass/><p>Nenhuma proposta registrada.</p></div>:<div className="proposal-list">{proposals.map(p=><article className="proposal-card" key={p.id}><div className="proposal-status">{p.status==='pending'?'Aguardando aprovação':p.status==='approved'?'Aprovada':'Recusada'}</div><h3>{p.title}</h3><p>{p.reason}</p><small>Dia: {days.find(d=>d.id===p.dayId)?.date||p.dayId}</small>{p.status==='pending'&&<div className="proposal-actions"><button className="secondary" onClick={()=>decideProposal(p,false)}>Recusar</button><button className="primary" onClick={()=>decideProposal(p,true)}><Check size={15}/> Aprovar e aplicar</button></div>}</article>)}</div>}</section>}
      </>}
    </main>
    <footer><span>Férias 2027 · Porto Seguro</span><span>Compartilhado entre os dois viajantes</span></footer>

    {editDay&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setEditDay(null)}}><form className="modal" onSubmit={e=>{e.preventDefault();saveDay()}}><div className="modal-head"><div><p className="eyebrow">EDITAR PLANEJAMENTO</p><h2>{editDay.date} · {editDay.weekday}</h2></div><button type="button" className="icon-btn" onClick={()=>setEditDay(null)}><X/></button></div><label>Título<input value={editDay.title} onChange={e=>setEditDay({...editDay,title:e.target.value})}/></label><label>Resumo<textarea rows={4} value={editDay.summary} onChange={e=>setEditDay({...editDay,summary:e.target.value})}/></label><label>Destinos (um por linha)<textarea rows={5} value={editDay.destinations.join('\n')} onChange={e=>setEditDay({...editDay,destinations:e.target.value.split('\n').map(x=>x.trim()).filter(Boolean)})}/></label><label>Observações<textarea rows={3} value={editDay.notes} onChange={e=>setEditDay({...editDay,notes:e.target.value})}/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setEditDay(null)}>Cancelar</button><button className="primary" disabled={saving}><Save size={16}/> Salvar</button></div></form></div>}
    {expenseOpen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setExpenseOpen(false)}}><form className="modal" onSubmit={saveExpense}><div className="modal-head"><div><p className="eyebrow">CONTROLE FINANCEIRO</p><h2>Nova despesa</h2></div><button type="button" className="icon-btn" onClick={()=>setExpenseOpen(false)}><X/></button></div><label>Descrição<input value={expenseForm.title} onChange={e=>setExpenseForm({...expenseForm,title:e.target.value})} required placeholder="Ex.: almoço, estacionamento…"/></label><div className="form-grid"><label>Valor (R$)<input type="number" min="0.01" step="0.01" value={expenseForm.amount} onChange={e=>setExpenseForm({...expenseForm,amount:e.target.value})} required/></label><label>Data<input type="date" value={expenseForm.date} onChange={e=>setExpenseForm({...expenseForm,date:e.target.value})}/></label></div><label>Categoria<select value={expenseForm.category} onChange={e=>setExpenseForm({...expenseForm,category:e.target.value})}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>Observação (opcional)<input value={expenseForm.note} onChange={e=>setExpenseForm({...expenseForm,note:e.target.value})}/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setExpenseOpen(false)}>Cancelar</button><button className="primary" disabled={saving}><Save size={16}/> Registrar</button></div></form></div>}
    {proposalOpen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setProposalOpen(false)}}><form className="modal" onSubmit={saveProposal}><div className="modal-head"><div><p className="eyebrow">PROPOSTA PARA A FAMÍLIA</p><h2>Nova alternativa</h2></div><button type="button" className="icon-btn" onClick={()=>setProposalOpen(false)}><X/></button></div><label>Dia do roteiro<select value={proposalForm.dayId} onChange={e=>setProposalForm({...proposalForm,dayId:e.target.value})}>{days.map(d=><option value={d.id} key={d.id}>{d.date} · {d.title}</option>)}</select></label><label>Destino ou novo plano<input value={proposalForm.title} onChange={e=>setProposalForm({...proposalForm,title:e.target.value})} required placeholder="Ex.: trocar Espelho por Praia dos Nativos"/></label><label>Motivo / justificativa<textarea rows={4} value={proposalForm.reason} onChange={e=>setProposalForm({...proposalForm,reason:e.target.value})} placeholder="Chuva, maré, estrada, distância…"/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setProposalOpen(false)}>Cancelar</button><button className="primary"><Save size={16}/> Enviar para aprovação</button></div></form></div>}
    {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice}<button><X size={14}/></button></div>}
  </div>
}