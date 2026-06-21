# IA que Pensa Comigo — Sistema de Inscrições com Notion

Formulário de inscrição integrado ao Notion via API.  
Curso prático de produção acadêmica com IA — artigos, TCC, dissertação e tese sem marca de IA e sem plágio.  
Cada inscrição gera comprovante PDF, envia e-mail de confirmação e cria página no Notion.

---

## Estrutura

```
minicurso-inscricao/
├── api/index.js       → Entry point para Vercel (serverless)
├── server.js          → Backend Express (roda local ou Vercel)
├── vercel.json        → Config de deploy Vercel
├── .env               → Credenciais (NUNCA suba pro GitHub)
├── .env.example       → Modelo do .env
├── package.json       → Dependências
└── public/
    ├── index.html     → Formulário de inscrição
    ├── uploads/       → Comprovantes (apenas local)
    └── receipts/      → PDFs gerados (apenas local)
```

---

## Configuração

### 1. Criar integração no Notion
1. Acesse https://www.notion.so/my-integrations
2. **"+ New integration"** → dê um nome → selecione o workspace → **Submit**
3. Copie o **Internal Integration Token**

### 2. Criar o banco de dados
Crie uma página no Notion com um bloco **Database**. Adicione as colunas:

| Coluna | Tipo |
|---|---|
| Nome | Title |
| E-mail | Email |
| WhatsApp | Phone |
| Nível de Formação | Select |
| Área de Atuação | Select |
| Ocupação | Select |
| Experiência com IA | Select |
| Interesses | Multi-select |
| Como Soube | Select |
| Observações | Text |
| Comprovante | Files & media (local) **ou** Text (Vercel) |
| Status | Select (Nova inscrição, Contatado, Confirmado, Cancelado) |
| Pagamento | Select (Pendente, Pago, Isento) |
| Data de Inscrição | Date |

### 3. Conectar integração ao banco
No banco, clique em **"..."** → **Connections** → **"Connect to"** → selecione sua integração.

### 4. Obter Database ID
Na URL do banco, copie os 32 caracteres antes do `?`.

### 5. Configurar .env
```bash
cp .env.example .env
```

```env
NOTION_TOKEN=secret_SeuToken
NOTION_DATABASE_ID=SeuDatabaseId
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=seuemail@gmail.com
SMTP_PASS=suasenhaapp
SMTP_FROM=seuemail@gmail.com
```

### 6. Rodar local
```bash
npm install
node server.js
```

Acesse: `http://localhost:3000`

---

## Deploy na Vercel

1. Suba o projeto no GitHub (sem `.env`)
2. Acesse https://vercel.com e clique em **Add New → Project**
3. Conecte seu repositório
4. Em **Environment Variables**, adicione:
   - `NOTION_TOKEN`
   - `NOTION_DATABASE_ID`
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (opcional)
5. Clique em **Deploy**

A Vercel detecta automaticamente o `vercel.json` e o `api/index.js`.

> **Importante:** Na Vercel, a coluna **Comprovante** no Notion deve ser do tipo **Text** (não Files & media), pois o arquivo é enviado por e-mail em vez de hospedado.

---

## Testar

```bash
curl https://seu-app.vercel.app/status
```

Deve retornar:
```json
{ "status": "online", "timestamp": "..." }
```

---

## Problemas comuns

| Erro | Causa | Solução |
|---|---|---|
| `401 Unauthorized` | Token inválido | Verifique `NOTION_TOKEN` |
| `404 Not Found` | Database ID errado | Verifique `NOTION_DATABASE_ID` |
| `400 Bad Request` | Nome de coluna errado | Confira os nomes exatos no Notion |
| Formulário não conecta | URL errada no HTML | Atualize `const API_URL` no `index.html` |
