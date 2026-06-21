require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Client } = require('@notionhq/client');
const path = require('path');
const fs = require('fs');
const os = require('os');
const multer = require('multer');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const isVercel = !!process.env.VERCEL;
const projectRoot = isVercel ? process.cwd() : __dirname;

// ── Diretórios ──
const tmpDir = isVercel ? os.tmpdir() : path.join(projectRoot, 'public');
const uploadDir = path.join(tmpDir, 'uploads');
const receiptDir = path.join(tmpDir, 'receipts');
if (!isVercel) {
  [uploadDir, receiptDir].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });
}

// ── Notion client ──
const notion = new Client({ auth: process.env.NOTION_TOKEN });
const DATABASE_ID = process.env.NOTION_DATABASE_ID;

// ── Multer (memória para Vercel, disco para local) ──
const storage = isVercel
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_, __, cb) => cb(null, uploadDir),
      filename: (_, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
      }
    });

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const allowed = ['.png', '.jpg', '.jpeg', '.pdf', '.webp'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) return cb(null, true);
    cb(new Error('Formato não permitido. Use PNG, JPG, PDF ou WEBP.'));
  }
});

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(projectRoot, 'public')));
if (isVercel) {
  app.use((req, res) => {
    if (req.method === 'GET') {
      res.sendFile(path.join(projectRoot, 'public', 'index.html'));
    } else {
      res.status(404).json({ ok: false, erro: 'Rota não encontrada.' });
    }
  });
}

// ── Gerar PDF em buffer ──
function gerarComprovanteBuffer(dados) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ layout: 'landscape', size: 'A5', margin: 30 });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const gold = '#E8A000';
    const navy = '#0D1F3C';
    const w = doc.page.width;
    const h = doc.page.height;

    doc.rect(0, 0, w, h).fill('#FAFAFA');
    doc.rect(0, 0, w, 14).fill(navy);
    doc.rect(0, h - 14, w, 14).fill(navy);
    doc.moveTo(0, 55).lineTo(w, 55).lineWidth(2).stroke(gold);
    doc.fontSize(16).font('Helvetica-Bold').fillColor(navy)
      .text('IA que Pensa Comigo', 30, 20, { align: 'center', width: w - 60 });
    doc.fontSize(10).font('Helvetica').fillColor('#666')
      .text('Comprovante de Inscrição', 30, 38, { align: 'center', width: w - 60 });

    const data = [
      ['Nome', dados.nome],
      ['E-mail', dados.email],
      ['WhatsApp', dados.whatsapp],
      ['Nível de Formação', dados.nivel],
      ['Área de Atuação', dados.area],
      ['Ocupação', dados.ocupacao || '—'],
      ['Experiência com IA', dados.experiencia || '—'],
      ['Curso', dados.interesses || '—'],
      ['Status', 'Nova inscrição'],
      ['Data', new Date().toLocaleDateString('pt-BR')],
    ];

    let y = 72;
    data.forEach(([label, value], i) => {
      const bg = i % 2 === 0 ? '#F0F4FA' : '#FFFFFF';
      doc.rect(30, y, w - 60, 18).fill(bg);
      doc.fontSize(8).font('Helvetica-Bold').fillColor(navy)
        .text(label, 34, y + 5, { width: 130, lineBreak: false });
      doc.fontSize(8).font('Helvetica').fillColor('#333')
        .text(String(value), 164, y + 5, { width: w - 200, lineBreak: true });
      y += 18;
    });

    y = Math.max(y + 8, h - 50);
    doc.fontSize(7).font('Helvetica').fillColor('#999')
      .text('Este comprovante é gerado automaticamente.', 30, y, { align: 'center', width: w - 60 });
    doc.fontSize(6).fillColor('#bbb')
      .text(`ID: ${dados.id} | Emitido em ${new Date().toISOString()}`, 30, y + 12, { align: 'center', width: w - 60 });

    doc.end();
  });
}

// ── Enviar e-mail ──
async function enviarEmail(dados, pdfBuffer) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    console.log('[!] SMTP não configurado — email não enviado.');
    return;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: false,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: `"IA que Pensa Comigo" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to: dados.email,
    subject: 'Inscrição Confirmada — IA que Pensa Comigo',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;background:#FAFAFA;border-radius:12px;padding:32px">
        <div style="background:#0D1F3C;border-radius:8px;padding:20px;text-align:center;margin-bottom:24px">
          <h1 style="color:#E8A000;margin:0;font-size:22px">IA que Pensa Comigo</h1>
          <p style="color:#fff;margin:8px 0 0;font-size:14px">Inscrição confirmada!</p>
        </div>
        <p style="font-size:14px;color:#333">Ol\u00e1 <strong>${dados.nome}</strong>,</p>
        <p style="font-size:14px;color:#555;line-height:1.5">
          Sua inscri\u00e7\u00e3o no minicurso <strong>"IA que Pensa Comigo"</strong> foi registrada com sucesso.
          Em breve voc\u00ea receber\u00e1 mais informa\u00e7\u00f5es no WhatsApp.
        </p>
        <table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:13px">
          <tr><td style="padding:8px 12px;background:#F0F4FA;color:#0D1F3C;font-weight:bold">E-mail</td>
              <td style="padding:8px 12px;background:#F0F4FA">${dados.email}</td></tr>
          <tr><td style="padding:8px 12px">WhatsApp</td>
              <td style="padding:8px 12px">${dados.whatsapp}</td></tr>
          <tr><td style="padding:8px 12px;background:#F0F4FA">\u00c1rea</td>
              <td style="padding:8px 12px;background:#F0F4FA">${dados.area}</td></tr>
          <tr><td style="padding:8px 12px">Data</td>
              <td style="padding:8px 12px">${new Date().toLocaleDateString('pt-BR')}</td></tr>
        </table>
        <p style="font-size:12px;color:#888">Seu comprovante de inscri\u00e7\u00e3o est\u00e1 em anexo.</p>
        <div style="border-top:1px solid #ddd;margin-top:24px;padding-top:16px;font-size:11px;color:#999;text-align:center">
          IA que Pensa Comigo \u2014 Produ\u00e7\u00e3o Acad\u00eamica com IA
        </div>
      </div>
    `,
    attachments: [{ filename: 'comprovante-inscricao.pdf', content: pdfBuffer }],
  });

  console.log(`[✓] Email enviado para ${dados.email}`);
}

// ── Rota de inscrição ──
app.post('/inscrever', (req, res, next) => {
  upload.single('comprovante')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ ok: false, erro: 'Arquivo muito grande. Máximo 5MB.' });
      }
      return res.status(400).json({ ok: false, erro: err.message || 'Erro no upload do comprovante.' });
    }
    next();
  });
}, async (req, res) => {
  try {
    const {
      nome, email, whatsapp, nivel, area,
      ocupacao, experiencia, interesses, canal, obs
    } = req.body;

    if (!nome || !email || !whatsapp || !nivel || !area) {
      return res.status(400).json({ ok: false, erro: 'Campos obrigatórios ausentes.' });
    }

    if (!req.file) {
      return res.status(400).json({ ok: false, erro: 'Comprovante de pagamento é obrigatório.' });
    }

    // ── Montar properties para Notion ──
    const properties = {
      'Nome': { title: [{ text: { content: nome } }] },
      'E-mail': { email },
      'WhatsApp': { phone_number: whatsapp },
      'Observações': { rich_text: [{ text: { content: obs || '' } }] },
      'Nível de Formação': { select: { name: nivel } },
      'Área de Atuação': { select: { name: area } },
      'Ocupação': { select: { name: ocupacao || 'Não informado' } },
      'Experiência com IA': { select: { name: experiencia || 'Não informado' } },
      'Como Soube': { select: { name: canal || 'Não informado' } },
      'Interesses': {
        multi_select: interesses
          ? interesses.split(',').map(i => ({ name: i.trim() }))
          : []
      },
      'Status': { select: { name: 'Nova inscrição' } },
      'Data de Inscrição': { date: { start: new Date().toISOString().split('T')[0] } },
      'Pagamento': { select: { name: 'Pendente' } },
    };

    // ── Comprovante ──
    if (isVercel) {
      const ext = path.extname(req.file.originalname);
      const savedName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      fs.writeFileSync(path.join(uploadDir, savedName), req.file.buffer);
      properties['Comprovante'] = {
        rich_text: [{ text: { content: `Comprovante recebido: ${req.file.originalname}` } }]
      };
    } else {
      const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
      properties['Comprovante'] = {
        files: [{ name: req.file.originalname, type: 'external', external: { url: fileUrl } }]
      };
    }

    const page = await notion.pages.create({ parent: { database_id: DATABASE_ID }, properties });
    const pageId = page.id.replace(/-/g, '');

    console.log(`[✓] Inscrição registrada: ${nome} — ${email}`);

    // ── Gerar PDF e enviar email ──
    let pdfBuffer = null;
    try {
      pdfBuffer = await gerarComprovanteBuffer({
        nome, email, whatsapp, nivel, area,
        ocupacao, experiencia, interesses, id: pageId
      });
      enviarEmail({ nome, email, whatsapp, nivel, area, ocupacao, experiencia, interesses }, pdfBuffer)
        .catch(err => console.error('[✗] Erro ao enviar email:', err.message));
    } catch (err) {
      console.error('[✗] Erro ao gerar comprovante PDF:', err.message);
    }

    res.json({
      ok: true,
      mensagem: 'Inscrição registrada com sucesso!',
      pdf: pdfBuffer ? pdfBuffer.toString('base64') : null
    });

  } catch (err) {
    console.error('[✗] Erro:', err.message);
    if (err.code === 'APIError' || err.status) {
      return res.status(400).json({ ok: false, erro: `Notion: ${err.message}` });
    }
    res.status(500).json({ ok: false, erro: 'Erro interno. Tente novamente.' });
  }
});

// ── Health check ──
app.get('/status', (_, res) => res.json({ status: 'online', timestamp: new Date().toISOString() }));

// ── Export para Vercel ──
module.exports = app;

// ── Iniciar servidor local ──
if (!isVercel) {
  app.listen(PORT, () => {
    console.log(`\n🚀 Servidor rodando em http://localhost:${PORT}`);
    console.log(`📋 Formulário disponível em http://localhost:${PORT}/index.html\n`);
  });
}
