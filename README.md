# Quality Cup HC — Portal Interno HCosta

Portal de reconhecimento interno com tema Copa do Mundo, desenvolvido para a **HCosta — Bauru, SP**.
Mais de 30 anos conectando pessoas. Mais de 3.000 colaboradores.

---

## 🏆 Sobre o projeto

O **Quality Cup HC** transforma monitoria de qualidade em campanha esportiva:
cards de operadores, ranking por equipe, manchetes da rodada e conquistas individuais —
tudo com visual de transmissão Copa do Mundo e identidade HCosta.

**Equipes da temporada:**
- Guardiões da Qualidade
- Elite da Monitoria
- Mestres da Conformidade
- Campeões do Atendimento

---

## 🚀 Rodar o projeto

### Pré-requisitos
- Node.js 18 ou superior
- npm 9 ou superior

### Windows (PowerShell ou CMD)

Abra o terminal na pasta raiz do projeto:

```powershell
npm config set registry https://registry.npmjs.org/
npm install --registry=https://registry.npmjs.org/
npm run dev
```

Isso sobe o **backend** (porta 3333) e o **frontend** (porta 5173) ao mesmo tempo.

Acesse: http://localhost:5173

### Mac / Linux

```bash
npm install
npm run dev
```

### Rodar separado (dois terminais)

Terminal 1 — Backend:
```bash
npm run dev -w backend
```

Terminal 2 — Frontend:
```bash
npm run dev -w frontend
```

---

## 🔑 Acesso padrão

| Campo | Valor |
|-------|-------|
| Nome  | Analista Qualidade |
| Senha | 1234 |

O usuário **Analista Qualidade** tem papel `quality` (acesso total).
Operadores são cadastrados pelo painel Admin.

---

## 📁 Estrutura

```
copa_qualidade_redesign/
├── backend/
│   ├── src/server.js       ← API Express (Node.js)
│   ├── data/               ← db.json gerado automaticamente
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx         ← Toda a UI React
│   │   ├── styles.css      ← Design Copa do Mundo × HCosta
│   │   └── main.tsx
│   ├── index.html
│   ├── vite.config.ts
│   └── package.json
├── package.json            ← Scripts raiz (workspaces)
└── README.md
```

---

## ⚙️ Funcionalidades

- **Login** por nome de usuário e senha
- **Visão Geral** — manchete, métricas, últimas publicações
- **Arena** — todos os cards da temporada
- **Ranking** — equipes e Top 5 operadores
- **Publicar** — formulário com preview ao vivo
- **Perfil** — histórico individual (nota visível só para o próprio ou Qualidade)
- **Conquistas** — badges desbloqueáveis por performance
- **Admin** — cadastro de operadores, revisão e destaque de publicações, reset de campanha

---

## 🌱 Variáveis de ambiente (opcional)

Crie `backend/.env` para personalizar:

```env
PORT=3333
APP_SECRET=troque-este-segredo-aqui
```

---

*Quality Cup HC · HCosta Bauru, SP · Inovando para conectar pessoas desde 1995*
