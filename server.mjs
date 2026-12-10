
import 'dotenv/config';
import express from 'express';
import nodemailer from 'nodemailer';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const PORT = 3001;

const root = dirname(fileURLToPath(import.meta.url));
const dataDir = join(root, 'data');
const dbFile = join(dataDir, 'leads.json');

const statuses = ['Новая', 'В работе', 'Завершена'];

await mkdir(dataDir, { recursive: true });

app.use(express.json({ limit: '100kb' }));

const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});

async function getLeads() {
  try {
    const data = await readFile(dbFile, 'utf8');
    const parsed = JSON.parse(data);

    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function saveLeads(leads) {
  await writeFile(dbFile, JSON.stringify(leads, null, 2));
}

// Отправка уведомления на Email
async function notifyEmail(lead) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const recipient = process.env.MAIL_TO;

  if (!user || !pass || !recipient) {
    console.error('Email: не настроены SMTP-параметры');
    return false;
  }

  const message = [
    'Поступила новая заявка с сайта.',
    '',
    `Клиент: ${lead.name}`,
    `Контакт: ${lead.contact}`,
    `Услуга: ${lead.service}`,
    `Дата: ${lead.date}`,
    '',
    'Заявка доступна в CRM DmaxLab.',
  ].join('\n');

  try {
    await mailer.sendMail({
      from: `"DmaxLab CRM" <DmaxLab@yandex.ru>`,
      to: recipient,
      subject: 'Новая заявка — DmaxLab',
      text: message,
    });

    console.log('Email: уведомление успешно отправлено');
    return true;
  } catch (error) {
    console.error(
      'Email send error:',
      error.code || error.message
    );

    return false;
  }
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Получение всех заявок
app.get('/api/leads', async (req, res) => {
  try {
    res.json(await getLeads());
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка чтения заявок' });
  }
});

// Перенос старых заявок из браузера
app.post('/api/leads/import', async (req, res) => {
  try {
    const current = await getLeads();

    if (current.length > 0) {
      return res.status(409).json({
        message: 'В базе уже есть заявки',
      });
    }

    if (!Array.isArray(req.body.leads)) {
      return res.status(400).json({
        message: 'Некорректный список заявок',
      });
    }

    const imported = req.body.leads.filter(
      (lead) =>
        lead.name &&
        lead.contact &&
        lead.service &&
        lead.status &&
        lead.date
    );

    await saveLeads(imported);

    res.json({
      success: true,
      count: imported.length,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка импорта' });
  }
});

// Создание заявки
app.post('/api/leads', async (req, res) => {
  try {
    const { name, contact, service } = req.body;

    if (
      typeof name !== 'string' || !name.trim() ||
      typeof contact !== 'string' || !contact.trim() ||
      typeof service !== 'string' || !service.trim()
    ) {
      return res.status(400).json({
        message: 'Заполните имя, контакт и услугу',
      });
    }

    const lead = {
      id: Date.now(),
      name: name.trim(),
      contact: contact.trim(),
      service: service.trim(),
      status: 'Новая',
      date: new Date().toLocaleDateString('ru-RU'),
    };

    const leads = await getLeads();

    leads.unshift(lead);
    await saveLeads(leads);

    const emailSent = await notifyEmail(lead);

    res.status(201).json({
      success: true,
      lead,
      emailSent,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Ошибка сохранения заявки',
    });
  }
});

// Редактирование заявки
app.patch('/api/leads/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const leads = await getLeads();

    const index = leads.findIndex((lead) => lead.id === id);

    if (index === -1) {
      return res.status(404).json({
        message: 'Заявка не найдена',
      });
    }

    const { name, contact, service, status } = req.body;

    if (status !== undefined && !statuses.includes(status)) {
      return res.status(400).json({
        message: 'Некорректный статус',
      });
    }

    leads[index] = {
      ...leads[index],
      ...(typeof name === 'string' ? { name: name.trim() } : {}),
      ...(typeof contact === 'string' ? { contact: contact.trim() } : {}),
      ...(typeof service === 'string' ? { service: service.trim() } : {}),
      ...(status ? { status } : {}),
    };

    await saveLeads(leads);

    res.json({
      success: true,
      lead: leads[index],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Ошибка обновления заявки',
    });
  }
});

// Удаление заявки
app.delete('/api/leads/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const leads = await getLeads();
    const updated = leads.filter((lead) => lead.id !== id);

    if (updated.length === leads.length) {
      return res.status(404).json({
        message: 'Заявка не найдена',
      });
    }

    await saveLeads(updated);

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: 'Ошибка удаления заявки',
    });
  }
});

app.listen(PORT, () => {
  console.log(`DmaxLab API запущен: http://localhost:${PORT}`);
});
