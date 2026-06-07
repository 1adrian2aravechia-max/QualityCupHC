
import express from 'express'
import cors from 'cors'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH   = path.join(__dirname, '..', 'data', 'db.json')
const PORT      = process.env.PORT || 3333
const SECRET    = process.env.APP_SECRET || 'troque-este-segredo-em-producao'

// Pasta do build do frontend (gerado por `npm run build -w frontend`)
const STATIC_DIR = path.join(__dirname, '..', '..', 'frontend', 'dist')

const TEAMS = [
  'Guardiões da Qualidade',
  'Elite da Monitoria',
  'Mestres da Conformidade',
  'Campeões do Atendimento'
]

const app = express()
app.use(cors({ origin: true }))
app.use(express.json({ limit: '12mb' }))

// ── Serve frontend estático em produção ──────────────────────────
if (fs.existsSync(STATIC_DIR)) {
  app.use(express.static(STATIC_DIR))
}

function id() {
  return crypto.randomUUID()
}

function slug(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

function title(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase())
}

function salt() {
  return crypto.randomBytes(16).toString('hex')
}

function hashPassword(password, userSalt) {
  return crypto
    .createHash('sha256')
    .update(`${userSalt}:${password}`)
    .digest('hex')
}

function makePassword(password) {
  const userSalt = salt()
  return { salt: userSalt, passwordHash: hashPassword(password, userSalt) }
}

function safeUser(user) {
  const { passwordHash, salt, ...safe } = user
  return safe
}

function signToken(user) {
  const payload = Buffer.from(JSON.stringify({
    userId: user.id,
    role: user.role,
    iat: Date.now()
  })).toString('base64url')

  const signature = crypto
    .createHmac('sha256', SECRET)
    .update(payload)
    .digest('base64url')

  return `${payload}.${signature}`
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null
  const [payload, signature] = token.split('.')
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(payload)
    .digest('base64url')

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
}

function ensureDb() {
  const dir = path.dirname(DB_PATH)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  if (!fs.existsSync(DB_PATH)) {
    const adminPassword = makePassword('1234')
    const initial = {
      users: [{
        id: id(),
        name: 'Analista Qualidade',
        username: slug('Analista Qualidade'),
        team: 'Guardiões da Qualidade',
        role: 'quality',
        ...adminPassword,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }],
      stickers: [],
      audit: []
    }
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2))
  }
}

function readDb() {
  ensureDb()
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'))
}

function writeDb(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2))
}

function audit(db, actor, action, meta = {}) {
  db.audit.unshift({
    id: id(),
    at: new Date().toISOString(),
    actorId: actor?.id || null,
    actorName: actor?.name || 'Sistema',
    action,
    meta
  })
  db.audit = db.audit.slice(0, 300)
}

function auth(required = true) {
  return (req, res, next) => {
    const token = req.headers.authorization?.replace('Bearer ', '')
    const decoded = verifyToken(token)
    if (!decoded) {
      if (!required) return next()
      return res.status(401).json({ error: 'Não autorizado.' })
    }

    const db = readDb()
    const user = db.users.find(item => item.id === decoded.userId)
    if (!user) return res.status(401).json({ error: 'Usuário não encontrado.' })
    req.user = user
    req.db = db
    next()
  }
}

function qualityOnly(req, res, next) {
  if (req.user?.role !== 'quality') return res.status(403).json({ error: 'Acesso exclusivo da Qualidade.' })
  next()
}

function buildStats(stickers) {
  const teamStats = TEAMS.map(team => {
    const rows = stickers.filter(sticker => sticker.team === team)
    const average = rows.length ? rows.reduce((sum, row) => sum + row.score, 0) / rows.length : 0
    return {
      team,
      count: rows.length,
      average,
      best: rows.length ? Math.max(...rows.map(row => row.score)) : 0
    }
  }).sort((a, b) => b.average - a.average || b.count - a.count)

  const byOperator = new Map()
  for (const sticker of stickers) {
    const current = byOperator.get(sticker.userId) || {
      userId: sticker.userId,
      name: sticker.name,
      team: sticker.team,
      scores: [],
      count: 0,
      best: 0,
      average: 0
    }
    current.scores.push(sticker.score)
    current.count = current.scores.length
    current.best = Math.max(current.best, sticker.score)
    current.average = current.scores.reduce((sum, score) => sum + score, 0) / current.scores.length
    byOperator.set(sticker.userId, current)
  }

  const operatorStats = [...byOperator.values()]
    .map(({ scores, ...row }) => row)
    .sort((a, b) => b.best - a.best || b.average - a.average)

  return {
    teamStats,
    operatorStats,
    topFive: operatorStats.slice(0, 5),
    generalAverage: stickers.length ? stickers.reduce((sum, item) => sum + item.score, 0) / stickers.length : 0,
    totalStickers: stickers.length,
    eliteCount: stickers.filter(item => item.score >= 95).length
  }
}

// ── API ──────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({ ok: true })
})

app.post('/api/login', (req, res) => {
  const { username, password } = req.body
  const db = readDb()
  const user = db.users.find(item => item.username === slug(username))
  if (!user) return res.status(401).json({ error: 'Nome ou senha inválidos.' })

  const passHash = hashPassword(password, user.salt)
  if (passHash !== user.passwordHash) return res.status(401).json({ error: 'Nome ou senha inválidos.' })

  res.json({
    token: signToken(user),
    user: safeUser(user)
  })
})

app.get('/api/state', auth(), (req, res) => {
  const db = req.db
  const users = req.user.role === 'quality'
    ? db.users.map(safeUser)
    : db.users.filter(user => user.role === 'operator').map(safeUser)

  res.json({
    me: safeUser(req.user),
    users,
    teams: TEAMS,
    stickers: db.stickers,
    stats: buildStats(db.stickers),
    audit: req.user.role === 'quality' ? db.audit.slice(0, 60) : []
  })
})

app.post('/api/operators', auth(), qualityOnly, (req, res) => {
  const db = req.db
  const name     = title(req.body.name)
  const team     = req.body.team
  const password = String(req.body.password || '').trim()

  if (!name) return res.status(400).json({ error: 'Nome obrigatório.' })
  if (!TEAMS.includes(team)) return res.status(400).json({ error: 'Equipe inválida.' })
  if (!password) return res.status(400).json({ error: 'Senha obrigatória.' })

  const username = slug(name)
  const existing = db.users.find(user => user.username === username)
  const passwordData = makePassword(password)

  if (existing) {
    existing.name = name
    existing.team = team
    existing.role = 'operator'
    existing.passwordHash = passwordData.passwordHash
    existing.salt = passwordData.salt
    existing.updatedAt = new Date().toISOString()
    audit(db, req.user, 'operator.updated', { name })
  } else {
    db.users.push({
      id: id(),
      name,
      username,
      team,
      role: 'operator',
      ...passwordData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    })
    audit(db, req.user, 'operator.created', { name })
  }

  writeDb(db)
  res.json({ ok: true })
})

app.delete('/api/operators/:operatorId', auth(), qualityOnly, (req, res) => {
  const db = req.db
  const target = db.users.find(user => user.id === req.params.operatorId)
  if (!target) return res.status(404).json({ error: 'Operador não encontrado.' })
  if (target.role === 'quality') return res.status(400).json({ error: 'Não é possível excluir este usuário.' })

  db.users = db.users.filter(user => user.id !== target.id)
  audit(db, req.user, 'operator.deleted', { name: target.name })
  writeDb(db)
  res.json({ ok: true })
})

app.post('/api/stickers', auth(), (req, res) => {
  const db = req.db
  const { operatorId, channel, score, photo } = req.body

  if (!['Voz', 'Digital', 'Híbrido'].includes(channel)) return res.status(400).json({ error: 'Canal inválido.' })

  const numericScore = Number(score)
  if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
    return res.status(400).json({ error: 'Nota inválida.' })
  }

  const operator = req.user.role === 'quality'
    ? db.users.find(user => user.id === operatorId && user.role === 'operator')
    : req.user

  if (!operator) return res.status(404).json({ error: 'Operador não encontrado.' })

  const sticker = {
    id: id(),
    userId: operator.id,
    name: operator.name,
    team: operator.team,
    channel,
    score: numericScore,
    photo: photo || '',
    note: '',
    highlight: false,
    createdAt: new Date().toISOString(),
    createdBy: req.user.name
  }

  db.stickers.unshift(sticker)
  audit(db, req.user, 'sticker.created', { name: sticker.name, score: sticker.score })
  writeDb(db)
  res.status(201).json({ sticker })
})

app.patch('/api/stickers/:stickerId', auth(), qualityOnly, (req, res) => {
  const db = req.db
  const sticker = db.stickers.find(item => item.id === req.params.stickerId)
  if (!sticker) return res.status(404).json({ error: 'Figurinha não encontrada.' })

  if (typeof req.body.note === 'string') sticker.note = req.body.note
  if (typeof req.body.highlight === 'boolean') sticker.highlight = req.body.highlight

  audit(db, req.user, 'sticker.updated', { id: sticker.id, name: sticker.name })
  writeDb(db)
  res.json({ sticker })
})

app.delete('/api/stickers/:stickerId', auth(), qualityOnly, (req, res) => {
  const db = req.db
  const sticker = db.stickers.find(item => item.id === req.params.stickerId)
  if (!sticker) return res.status(404).json({ error: 'Figurinha não encontrada.' })

  db.stickers = db.stickers.filter(item => item.id !== sticker.id)
  audit(db, req.user, 'sticker.deleted', { id: sticker.id, name: sticker.name })
  writeDb(db)
  res.json({ ok: true })
})

app.post('/api/reset', auth(), qualityOnly, (req, res) => {
  const adminPassword = makePassword('1234')
  const clean = {
    users: [{
      id: id(),
      name: 'Analista Qualidade',
      username: slug('Analista Qualidade'),
      team: 'Guardiões da Qualidade',
      role: 'quality',
      ...adminPassword,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }],
    stickers: [],
    audit: []
  }

  writeDb(clean)
  res.json({ ok: true })
})

// ── SPA fallback: qualquer rota não-API devolve o index.html ─────
if (fs.existsSync(STATIC_DIR)) {
  app.get('*', (req, res) => {
    res.sendFile(path.join(STATIC_DIR, 'index.html'))
  })
}

ensureDb()
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Quality Cup HC rodando na porta ${PORT}`)
})
