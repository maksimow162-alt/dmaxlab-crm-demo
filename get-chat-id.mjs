
import 'dotenv/config';

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.error('Не найден токен в файле .env');
  process.exit(1);
}

const response = await fetch(
  `https://api.telegram.org/bot${token}/getUpdates`
);

const data = await response.json();

if (!data.ok) {
  console.error('Ошибка Telegram API:', data.description);
  process.exit(1);
}

const updates = data.result || [];

if (updates.length === 0) {
  console.log('Сообщения не найдены. Напиши боту /start.');
} else {
  for (const update of updates) {
    const chat = update.message?.chat;

    if (chat) {
      console.log('Имя:', chat.first_name);
      console.log('Username:', chat.username || 'не указан');
      console.log('Chat ID:', chat.id);
    }
  }
}
