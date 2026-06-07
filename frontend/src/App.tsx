import React, { useEffect, useMemo, useState } from 'react'

type Role    = 'quality' | 'operator'
type Team    = 'Guardiões da Qualidade' | 'Elite da Monitoria' | 'Mestres da Conformidade' | 'Campeões do Atendimento'
type Channel = 'Voz' | 'Digital' | 'Híbrido'
type Page    = 'overview' | 'arena' | 'ranking' | 'studio' | 'profile' | 'rewards' | 'admin'

type User = {
  id: string; name: string; username: string; team: Team; role: Role
}
type Sticker = {
  id: string; userId: string; name: string; team: Team; channel: Channel
  score: number; photo?: string; note?: string; highlight?: boolean
  createdAt: string; createdBy: string
}
type StatePayload = {
  me: User; users: User[]; teams: Team[]; stickers: Sticker[]
  audit: Array<{ id: string; at: string; actorName: string; action: string }>
  stats: {
    generalAverage: number; totalStickers: number; eliteCount: number
    teamStats: Array<{ team: Team; count: number; average: number; best: number }>
    operatorStats: Array<{ userId: string; name: string; team: Team; count: number; average: number; best: number }>
    topFive: Array<{ userId: string; name: string; team: Team; count: number; average: number; best: number }>
  }
}

const API       = '/api'
const TOKEN_KEY = 'copa_quality_token_platform'

function fmt(v: number) { return v.toFixed(1).replace('.', ',') }

function badge(score: number) {
  if (score >= 95) return { label: 'Bola de Ouro',   icon: '🏆', tone: 'gold'  }
  if (score >= 90) return { label: 'Craque',          icon: '⭐', tone: 'green' }
  if (score >= 85) return { label: 'Classificado',    icon: '✅', tone: 'blue'  }
  if (score >= 70) return { label: 'Em evolução',     icon: '📈', tone: 'soft'  }
  return              { label: 'Em treinamento',   icon: '🎯', tone: 'red'   }
}

async function fileToDataUrl(file?: File): Promise<string> {
  if (!file) return ''
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload  = () => resolve(String(r.result))
    r.onerror = reject
    r.readAsDataURL(file)
  })
}

/* ─────────────────────────────────── APP ROOT ─────────────────────────────────── */
export default function App() {
  const [token,        setToken]        = useState(localStorage.getItem(TOKEN_KEY) || '')
  const [state,        setState]        = useState<StatePayload | null>(null)
  const [page,         setPage]         = useState<Page>('overview')
  const [targetUserId, setTargetUserId] = useState<string | null>(null)
  const [toast,        setToast]        = useState('')
  const [loading,      setLoading]      = useState(true)

  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (options.headers) Object.assign(headers, options.headers)
    if (token) headers.Authorization = `Bearer ${token}`
    const res  = await fetch(`${API}${path}`, { ...options, headers })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || 'Erro na requisição.')
    return data as T
  }

  function notify(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(''), 2800)
  }

  async function refresh() {
    if (!token) { setState(null); setLoading(false); return }
    try {
      const data = await request<StatePayload>('/state')
      setState(data)
    } catch {
      localStorage.removeItem(TOKEN_KEY)
      setToken(''); setState(null)
    } finally { setLoading(false) }
  }

  useEffect(() => { refresh() }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  async function login(username: string, password: string) {
    try {
      const res  = await fetch(`${API}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao entrar.')
      localStorage.setItem(TOKEN_KEY, data.token)
      setToken(data.token)
      setPage('overview')
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao entrar.')
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY)
    setToken(''); setState(null); setTargetUserId(null); setPage('overview')
  }

  function go(next: Page) {
    if (next === 'admin' && state?.me.role !== 'quality') return notify('Área exclusiva da Qualidade.')
    if (['profile','rewards'].includes(next) && !targetUserId) setTargetUserId(state?.me.id || null)
    if (!['profile','rewards'].includes(next)) setTargetUserId(null)
    setPage(next)
  }

  async function mutate(action: () => Promise<unknown>, success?: string) {
    try { await action(); await refresh(); if (success) notify(success) }
    catch (err) { notify(err instanceof Error ? err.message : 'Erro inesperado.') }
  }

  const targetUser    = state?.users.find(u => u.id === (targetUserId || state.me.id)) || state?.me
  const targetStickers = useMemo(() => {
    if (!state || !targetUser) return []
    return state.stickers
      .filter(s => s.userId === targetUser.id)
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
  }, [state, targetUser])

  if (loading) return <div className="loading">⚽ Carregando Quality Cup HC…</div>
  if (!state || !token) return <Login onLogin={login} toast={toast} />

  return (
    <main className="platform">
      <Header state={state} page={page} go={go} logout={logout} />
      <section className="workspace">
        {page === 'overview' && (
          <Overview state={state} go={go} setTargetUserId={setTargetUserId} />
        )}
        {page === 'arena' && (
          <Arena state={state} setTargetUserId={setTargetUserId} setPage={setPage} />
        )}
        {page === 'ranking' && <Ranking state={state} />}
        {page === 'studio' && (
          <Studio
            state={state}
            save={payload =>
              mutate(
                () => request('/stickers', { method: 'POST', body: JSON.stringify(payload) }),
                payload.score >= 85 ? 'Destaque publicado! Conquista atualizada.' : 'Destaque publicado com sucesso.'
              ).then(() => setPage('overview'))
            }
          />
        )}
        {page === 'profile' && targetUser && (
          <Profile
            state={state} user={targetUser} stickers={targetStickers}
            goRewards={() => go('rewards')}
          />
        )}
        {page === 'rewards' && targetUser && (
          <Rewards state={state} user={targetUser} stickers={targetStickers} />
        )}
        {page === 'admin' && (
          <Admin
            state={state} request={request} refresh={refresh} notify={notify}
            reset={() =>
              mutate(() => request('/reset', { method: 'POST' }), 'Campanha reiniciada.').then(logout)
            }
          />
        )}
      </section>

      {/* Rodapé de marca HCosta */}
      <footer className="hc-footer">
        <div className="hc-footer-brand">
          <strong>HC</strong>
          <div>
            <div>HCosta — Bauru, SP</div>
            <small>Quality Cup · Temporada interna · Plataforma de reconhecimento</small>
          </div>
        </div>
        <small>Inovando para conectar pessoas desde 1995 · +3.000 colaboradores</small>
      </footer>

      {toast && <div className="toast">{toast}</div>}
    </main>
  )
}

/* ─────────────────────────────────── LOGIN ─────────────────────────────────── */
function Login({ onLogin, toast }: { onLogin: (u: string, p: string) => void; toast: string }) {
  const [username, setUsername] = useState('Analista Qualidade')
  const [password, setPassword] = useState('1234')

  return (
    <main className="loginScene">
      <section className="loginHeroPro">
        <div className="grass-line" />
        {/* Marca HC no canto */}
        <div className="hc-watermark">
          <span className="hc-badge">HC</span>
          <span className="hc-sub">Bauru · SP</span>
        </div>

        <div className="sitePill">Quality Cup HC · Temporada interna</div>
        <h1>
          Quality<br />
          <span className="hc-gold">Cup HC</span>
        </h1>
        <p>
          Portal esportivo interno da HCosta: transforme nota boa em reconhecimento,
          disputa saudável e história de campanha — no estilo Copa do Mundo.
        </p>
      </section>

      <section className="loginBox">
        <span className="label">Acesso seguro · HCosta</span>
        <h2>Entrar no portal</h2>
        <p>
          Operadores são cadastrados pela equipe de Qualidade.
          Nome, equipe e função ficam definidos pelo sistema.
        </p>
        <form className="form loginForm" onSubmit={e => { e.preventDefault(); onLogin(username, password) }}>
          <label>
            Nome de acesso
            <input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" />
          </label>
          <label>
            Senha
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          <button type="submit">Entrar agora →</button>
        </form>
        <small>Acesso padrão: Analista Qualidade / 1234</small>
        {toast && <div className="inlineToast">{toast}</div>}
      </section>
    </main>
  )
}

/* ─────────────────────────────────── HEADER ─────────────────────────────────── */
function Header({ state, page, go, logout }: {
  state: StatePayload; page: Page; go: (p: Page) => void; logout: () => void
}) {
  const nav: Array<[Page, string]> = [
    ['overview', 'Visão Geral'],
    ['arena',    'Arena'],
    ['ranking',  'Ranking'],
    ['studio',   'Publicar'],
    ['profile',  'Meu Perfil'],
    ['rewards',  'Conquistas'],
  ]
  return (
    <header className="siteHeader">
      <div className="logoMark">
        <div>HC</div>
        <section>
          <strong>Quality Cup HC</strong>
          <span>{state.me.role === 'quality' ? 'Painel da Qualidade' : state.me.team}</span>
        </section>
      </div>

      <nav>
        {nav.map(([id, label]) => (
          <button key={id} className={page === id ? 'active' : ''} onClick={() => go(id)}>
            {label}
          </button>
        ))}
        {state.me.role === 'quality' && (
          <button className={page === 'admin' ? 'active' : ''} onClick={() => go('admin')}>Admin</button>
        )}
      </nav>

      <div className="account">
        <span>{state.me.name}</span>
        <button onClick={logout}>Sair</button>
      </div>
    </header>
  )
}

/* ─────────────────────────────────── OVERVIEW ─────────────────────────────────── */
function Overview({ state, go, setTargetUserId }: {
  state: StatePayload; go: (p: Page) => void; setTargetUserId: (id: string) => void
}) {
  const featured = state.stickers.find(s => s.highlight)
    || state.stickers.find(s => s.score >= 95)
    || state.stickers[0]
  const leader = state.stats.teamStats.find(t => t.count > 0)

  return (
    <div className="pageGrid">
      <section className="landingHero">
        <div>
          <span className="label">⚽ Portal da temporada · HCosta Bauru</span>
          <h1>A temporada da <em>qualidade</em> começa aqui.</h1>
          <p>
            Portal interno com clima de Copa do Mundo: manchetes ao vivo,
            ranking por equipe, publicações e privacidade individual — tudo no estilo HCosta.
          </p>
          <div className="heroActions">
            <button onClick={() => go('studio')}>Publicar destaque</button>
            <button className="secondary" onClick={() => go('arena')}>Ver arena →</button>
          </div>
        </div>
        <div className="heroVisual">
          <div className="visualCircle">⚽</div>
          <div className="floatingData top">Média geral · {fmt(state.stats.generalAverage)}</div>
          <div className="floatingData bottom">Notas privadas por operador</div>
        </div>
      </section>

      <div className="bento">
        <Metric title="Equipe líder"   value={leader?.team || 'Sem dados'}           detail={leader ? `média ${fmt(leader.average)}` : 'sem publicações'} />
        <Metric title="Publicações"    value={state.stats.totalStickers}              detail="cards ativos" />
        <Metric title="Destaques 95+"  value={state.stats.eliteCount}                 detail="bola de ouro" />
        <Metric title="Média geral"   value={fmt(state.stats.generalAverage)}       detail="temporada" />
      </div>

      <section className="featurePanel newsFeature">
        <div>
          <span className="label">📰 Manchete da rodada</span>
          <h2>{featured?.name || 'Aguardando primeira publicação'}</h2>
          <p>
            {featured
              ? `${featured.team} · ${featured.channel} · ${badge(featured.score).icon} ${badge(featured.score).label}`
              : 'Publique o primeiro card para iniciar a campanha da temporada.'}
          </p>
        </div>
        {featured && <ModernCard sticker={featured} me={state.me} />}
      </section>

      <Panel title="Últimas da arena" action={<button className="secondary" onClick={() => go('arena')}>Ver todas →</button>}>
        <div className="cardRail">
          {state.stickers.slice(0, 6).map(s => (
            <ModernCard
              key={s.id} sticker={s} me={state.me}
              onOpen={() => { setTargetUserId(s.userId); go('profile') }}
            />
          ))}
          {!state.stickers.length && <Empty text="Nenhuma publicação ainda. Seja o primeiro a publicar!" />}
        </div>
      </Panel>
    </div>
  )
}

/* ─────────────────────────────────── ARENA ─────────────────────────────────── */
function Arena({ state, setTargetUserId, setPage }: {
  state: StatePayload; setTargetUserId: (id: string) => void; setPage: (p: Page) => void
}) {
  return (
    <Panel title="Arena Quality Cup HC" subtitle="Cobertura completa de todas as publicações da campanha.">
      <div className="arenaGrid">
        {state.stickers.map(s => (
          <ModernCard
            key={s.id} sticker={s} me={state.me}
            onOpen={() => {
              if (state.me.role !== 'quality' && s.userId !== state.me.id) return
              setTargetUserId(s.userId)
              setPage('profile')
            }}
          />
        ))}
        {!state.stickers.length && <Empty text="A arena ainda está vazia. Publique o primeiro destaque!" />}
      </div>
    </Panel>
  )
}

/* ─────────────────────────────────── CARD ─────────────────────────────────── */
function ModernCard({ sticker, me, onOpen }: { sticker: Sticker; me: User; onOpen?: () => void }) {
  const canSee = me.role === 'quality' || me.id === sticker.userId
  const b      = badge(sticker.score)

  return (
    <article
      className={`modernCard${sticker.highlight ? ' featured' : ''}`}
      data-tone={b.tone}
      onClick={onOpen}
      style={{ cursor: onOpen ? 'pointer' : 'default' }}
    >
      <div className="cardInner">
        {/* ── Topo: foto / avatar + score + badge ── */}
        <div className="cardTop">
          {/* Score grande estilo figurinha */}
          <div className="cardScore">
            <strong className={canSee ? '' : 'blur'}>
              {canSee ? sticker.score : '??'}
            </strong>
            <span>nota</span>
          </div>

          {/* Badge de nível (canto direito) */}
          <div className="cardBadgePill">{b.icon} {b.label}</div>

          {/* Foto ou avatar */}
          {sticker.photo
            ? <img className="cardPhoto" src={sticker.photo} alt={sticker.name} />
            : <div className="cardAvatar">{sticker.name.slice(0, 1).toUpperCase()}</div>
          }
        </div>

        {/* ── Rodapé: nome + info ── */}
        <div className="cardBottom">
          <div className="cardName">{sticker.name}</div>
          <div className="cardTeam">{sticker.team}</div>
          <div className="cardMeta">
            <span className="cardLabel">{sticker.channel}</span>
            <span className="cardChannel">HC · {new Date(sticker.createdAt).getFullYear() || '—'}</span>
          </div>
          {sticker.note && sticker.note !== 'Prévia da publicação' && (
            <div className="cardNote">"{sticker.note}"</div>
          )}
          {onOpen && (
            <div className="cardAction">
              <button
                className="textButton"
                onClick={e => { e.stopPropagation(); onOpen() }}
              >
                Ver perfil →
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

/* ─────────────────────────────────── RANKING ─────────────────────────────────── */
function Ranking({ state }: { state: StatePayload }) {
  return (
    <div className="twoPane">
      <Panel title="Classificação por equipes" subtitle="Ordenado pela média geral da equipe.">
        <div className="rankingList">
          {state.stats.teamStats.map((t, i) => (
            <div key={t.team} className={`rankingItem${i === 0 && t.count ? ' leader' : ''}`}>
              <span>{i + 1}</span>
              <div>
                <strong>{t.team}</strong>
                <small>{t.count} publicações · melhor {t.best || 0}</small>
                <i><b style={{ width: `${Math.min((t.average / 95) * 100, 100)}%` }} /></i>
              </div>
              <em>{t.count ? fmt(t.average) : '0,0'}</em>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Top 5 operadores" subtitle="Maior nota individual registrada na temporada.">
        <div className="rankingList">
          {state.stats.topFive.length
            ? state.stats.topFive.map((op, i) => (
                <div key={op.userId} className="rankingItem compact">
                  <span>{i + 1}</span>
                  <div>
                    <strong>{op.name}</strong>
                    <small>{op.team} · {op.count} publicações</small>
                  </div>
                  <em>{op.best}</em>
                </div>
              ))
            : <Empty text="Sem operadores ranqueados ainda." />
          }
        </div>
      </Panel>
    </div>
  )
}

/* ─────────────────────────────────── STUDIO ─────────────────────────────────── */
function Studio({ state, save }: {
  state: StatePayload
  save: (p: { operatorId?: string; channel: Channel; score: number; photo: string }) => Promise<void>
}) {
  const operators  = state.users.filter(u => u.role === 'operator')
  const [operatorId, setOperatorId] = useState(
    state.me.role === 'operator' ? state.me.id : (operators[0]?.id || '')
  )
  const operator = state.me.role === 'operator'
    ? state.me
    : operators.find(u => u.id === operatorId)

  const [channel, setChannel] = useState<Channel>('Voz')
  const [score,   setScore]   = useState(90)
  const [photo,   setPhoto]   = useState('')
  const [saving,  setSaving]  = useState(false)

  useEffect(() => {
    if (state.me.role === 'operator') setOperatorId(state.me.id)
    else if (!operatorId && operators[0]) setOperatorId(operators[0].id)
  }, [state.me, operators, operatorId])

  if (state.me.role === 'quality' && !operators.length) {
    return (
      <Panel title="Publicar destaque" subtitle="Cadastre operadores no Admin antes de publicar.">
        <Empty text="Nenhum operador cadastrado. Vá até Admin → Cadastro de operadores." />
      </Panel>
    )
  }

  const b = badge(score)
  const scoreColor = b.tone === 'gold'  ? '#f5c842'
                   : b.tone === 'green' ? '#00a850'
                   : b.tone === 'blue'  ? '#1a8fff'
                   : b.tone === 'red'   ? '#e63946'
                   : '#5a7060'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    await save({ operatorId, channel, score, photo })
    setSaving(false)
  }

  return (
    <div className="studioLayout">
      {/* ── Formulário ── */}
      <Panel
        title="Publicar destaque"
        subtitle={`Publicando para ${operator?.name || '—'} · ${operator?.team || ''}`}
      >
        <form className="form" onSubmit={handleSubmit}>

          {state.me.role === 'quality' && (
            <label>
              Operador
              <select value={operatorId} onChange={e => { setOperatorId(e.target.value); setPhoto('') }}>
                {operators.map(u => <option key={u.id} value={u.id}>{u.name} — {u.team}</option>)}
              </select>
            </label>
          )}

          {state.me.role === 'operator' && (
            <label>
              Operador
              <input value={state.me.name} readOnly />
            </label>
          )}

          <label>
            Canal de atendimento
            <select value={channel} onChange={e => setChannel(e.target.value as Channel)}>
              <option value="Voz">📞 Voz</option>
              <option value="Digital">💬 Digital</option>
              <option value="Híbrido">🔀 Híbrido</option>
            </select>
          </label>

          <label>
            Foto do operador (opcional)
            <input
              type="file"
              accept="image/*"
              onChange={e => fileToDataUrl(e.target.files?.[0]).then(setPhoto)}
            />
          </label>

          <label>
            Nota da monitoria
            <div className="range">
              <input
                type="range"
                min={0} max={100}
                value={score}
                onChange={e => setScore(Number(e.target.value))}
              />
              <b style={{ color: scoreColor }}>{score}</b>
            </div>
            {/* Barra colorida de score */}
            <div className="scoreBar">
              <span style={{
                width: `${score}%`,
                background: `linear-gradient(90deg, ${scoreColor}88, ${scoreColor})`
              }} />
            </div>
            <small style={{ color: scoreColor, fontSize: 11, fontWeight: 700, marginTop: 4, display: 'block' }}>
              {b.icon} {b.label} — {score >= 85 ? 'Vai gerar conquista!' : score >= 70 ? 'Em desenvolvimento' : 'Precisa melhorar'}
            </small>
          </label>

          <button type="submit" disabled={saving} style={{ opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Publicando…' : 'Publicar destaque ⚽'}
          </button>
        </form>
      </Panel>

      {/* ── Preview ── */}
      <section className="previewPanel">
        <div className="previewHeader">
          <h3>Prévia da figurinha</h3>
          <span>ao vivo</span>
        </div>

        {operator && (
          <ModernCard
            sticker={{
              id: 'preview',
              userId: operator.id,
              name: operator.name,
              team: operator.team,
              channel,
              score,
              photo,
              note: '',
              createdAt: new Date().toISOString(),
              createdBy: state.me.name
            }}
            me={state.me}
          />
        )}

        <p className="previewTip">
          A figurinha é atualizada em tempo real conforme você preenche o formulário.
        </p>
      </section>
    </div>
  )
}

/* ─────────────────────────────────── PROFILE ─────────────────────────────────── */
function Profile({ state, user, stickers, goRewards }: {
  state: StatePayload; user: User; stickers: Sticker[]; goRewards: () => void
}) {
  const avg   = stickers.length ? stickers.reduce((s, c) => s + c.score, 0) / stickers.length : 0
  const best  = stickers.length ? Math.max(...stickers.map(s => s.score)) : 0
  const photo = stickers.find(s => s.photo)?.photo

  return (
    <div className="profileLayout">
      <aside className="profileHero">
        <div className="avatar">
          {photo ? <img src={photo} alt={user.name} /> : user.name.slice(0, 1)}
        </div>
        <h2>{user.name}</h2>
        <p>{user.team}</p>
        <section>
          <Metric title="Média"        value={fmt(avg)}      detail="histórico geral" />
          <Metric title="Melhor nota"  value={best}          detail="recorde pessoal" />
          <Metric title="Publicações"  value={stickers.length} detail="total na temporada" />
        </section>
        <button onClick={goRewards}>Ver conquistas →</button>
      </aside>

      <Panel title={`Histórico de ${user.name}`} subtitle="Todas as publicações do operador nesta temporada.">
        <div className="arenaGrid">
          {stickers.map(s => <ModernCard key={s.id} sticker={s} me={state.me} />)}
          {!stickers.length && <Empty text="Este perfil ainda não possui publicações." />}
        </div>
      </Panel>
    </div>
  )
}

/* ─────────────────────────────────── REWARDS ─────────────────────────────────── */
function Rewards({ state, user, stickers }: { state: StatePayload; user: User; stickers: Sticker[] }) {
  const best   = stickers.length ? Math.max(...stickers.map(s => s.score)) : 0
  const count  = stickers.length
  const leader = state.stats.teamStats.find(t => t.count > 0)

  const rewards: Array<[string, string, boolean, number]> = [
    ['🎟️', 'Primeira publicação',  count >= 1,  Math.min(count / 1 * 100, 100)],
    ['✅',  'Meta 85+',             best >= 85,  Math.min(best / 85 * 100, 100)],
    ['⭐',  'Craque 90+',           best >= 90,  Math.min(best / 90 * 100, 100)],
    ['🏆',  'Bola de Ouro 95+',     best >= 95,  Math.min(best / 95 * 100, 100)],
    ['📚',  'Colecionador (3+)',     count >= 3,  Math.min(count / 3 * 100, 100)],
    ['🔥',  'Top 5 da temporada',   state.stats.topFive.some(x => x.userId === user.id),
      state.stats.topFive.some(x => x.userId === user.id) ? 100 : 0],
    ['🥇',  'Equipe líder',
      count > 0 && user.team === leader?.team,
      count > 0 && user.team === leader?.team ? 100 : 0],
  ]

  return (
    <Panel title={`Conquistas de ${user.name}`} subtitle="Progresso individual na campanha Quality Cup HC.">
      <div className="rewardGrid">
        {rewards.map(([icon, title, done, progress]) => (
          <article key={title} className={done ? 'unlocked' : ''}>
            <span>{done ? icon : '🔒'}</span>
            <strong>{title}</strong>
            <i><b style={{ width: `${progress}%` }} /></i>
            <small>{done ? '✓ Desbloqueada' : 'Bloqueada'}</small>
          </article>
        ))}
      </div>
    </Panel>
  )
}

/* ─────────────────────────────────── ADMIN ─────────────────────────────────── */
function Admin({ state, request, refresh, notify, reset }: {
  state: StatePayload
  request: <T>(path: string, options?: RequestInit) => Promise<T>
  refresh: () => Promise<void>
  notify: (msg: string) => void
  reset: () => Promise<void>
}) {
  const [name,     setName]     = useState('')
  const [team,     setTeam]     = useState<Team>('Guardiões da Qualidade')
  const [password, setPassword] = useState('1234')
  const [notes,    setNotes]    = useState<Record<string, string>>({})

  async function saveOperator(e: React.FormEvent) {
    e.preventDefault()
    try {
      await request('/operators', { method: 'POST', body: JSON.stringify({ name, team, password }) })
      setName(''); setPassword('1234')
      await refresh(); notify('Operador salvo com sucesso.')
    } catch (err) { notify(err instanceof Error ? err.message : 'Erro ao salvar.') }
  }

  async function removeOperator(id: string) {
    if (!confirm('Excluir este operador do cadastro?')) return
    try {
      await request(`/operators/${id}`, { method: 'DELETE' })
      await refresh(); notify('Operador removido.')
    } catch (err) { notify(err instanceof Error ? err.message : 'Erro ao remover.') }
  }

  async function patchSticker(id: string, patch: Partial<Sticker>, msg: string) {
    try {
      await request(`/stickers/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
      await refresh(); notify(msg)
    } catch (err) { notify(err instanceof Error ? err.message : 'Erro ao atualizar.') }
  }

  async function deleteSticker(id: string) {
    if (!confirm('Excluir esta publicação permanentemente?')) return
    try {
      await request(`/stickers/${id}`, { method: 'DELETE' })
      await refresh(); notify('Publicação excluída.')
    } catch (err) { notify(err instanceof Error ? err.message : 'Erro ao excluir.') }
  }

  return (
    <div className="adminGrid">
      <section className="adminHero">
        <div>
          <span className="label">⚙️ Administração · Quality Cup HC</span>
          <h1>Central da Qualidade</h1>
          <p>Gerencie cadastros, revise publicações, destaque operadores e acompanhe toda a campanha.</p>
        </div>
        <button className="danger" onClick={reset}>Limpar campanha</button>
      </section>

      <div className="bento">
        <Metric title="Média geral"   value={fmt(state.stats.generalAverage)} detail="campanha" />
        <Metric title="Publicações"   value={state.stats.totalStickers}        detail="ativas"   />
        <Metric title="Notas 95+"     value={state.stats.eliteCount}           detail="destaques elite" />
        <Metric title="Operadores"    value={state.users.filter(u => u.role === 'operator').length} detail="ativos" />
      </div>

      <div className="twoPane">
        <Panel title="Cadastro de operadores">
          <form className="form" onSubmit={saveOperator}>
            <label>Nome completo<input value={name} onChange={e => setName(e.target.value)} required /></label>
            <label>
              Equipe
              <select value={team} onChange={e => setTeam(e.target.value as Team)}>
                {state.teams.map(t => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>Senha de acesso<input value={password} onChange={e => setPassword(e.target.value)} /></label>
            <button type="submit">Salvar operador</button>
          </form>

          <div className="operatorList" style={{ marginTop: 20 }}>
            {state.users.filter(u => u.role === 'operator').map(op => (
              <div key={op.id}>
                <section>
                  <strong>{op.name}</strong>
                  <small>{op.team}</small>
                </section>
                <div>
                  <button className="secondary" onClick={() => { setName(op.name); setTeam(op.team); setPassword('1234') }}>
                    Editar
                  </button>
                  <button className="secondary dangerText" onClick={() => removeOperator(op.id)}>Excluir</button>
                </div>
              </div>
            ))}
            {!state.users.filter(u => u.role === 'operator').length && (
              <Empty text="Nenhum operador cadastrado." />
            )}
          </div>
        </Panel>

        <Panel title="Revisão de publicações">
          <div className="reviewList">
            {state.stickers.map(s => (
              <article key={s.id}>
                <div>
                  <strong>{s.name} · Nota {s.score}</strong>
                  <small>{s.team} · {s.channel}</small>
                </div>
                <textarea
                  value={notes[s.id] ?? s.note ?? ''}
                  onChange={e => setNotes(prev => ({ ...prev, [s.id]: e.target.value }))}
                  placeholder="Ponto forte observado pela Qualidade…"
                />
                <section>
                  <button className="secondary" onClick={() => patchSticker(s.id, { note: notes[s.id] ?? s.note ?? '' }, 'Nota salva.')}>
                    Salvar
                  </button>
                  <button className="secondary" onClick={() => patchSticker(s.id, { highlight: !s.highlight }, s.highlight ? 'Destaque removido.' : 'Card destacado!')}>
                    {s.highlight ? 'Remover destaque' : 'Destacar'}
                  </button>
                  <button className="secondary dangerText" onClick={() => deleteSticker(s.id)}>Excluir</button>
                </section>
              </article>
            ))}
            {!state.stickers.length && <Empty text="Nenhuma publicação para revisar ainda." />}
          </div>
        </Panel>
      </div>
    </div>
  )
}

/* ─────────────────────────────────── SHARED COMPONENTS ─────────────────────────────────── */

function Panel({ title, subtitle, children, action }: {
  title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode
}) {
  return (
    <section className="panel">
      <header>
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

function Metric({ title, value, detail }: { title: string; value: string | number; detail: string }) {
  return (
    <article className="metric">
      <small>{title}</small>
      <strong>{value}</strong>
      <span>{detail}</span>
    </article>
  )
}

function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>
}
