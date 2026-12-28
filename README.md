# DreamX8801 — портфолио

Сайт-портфолио и Telegram-бот для заявок.

- `index.html` — сайт: услуги, проекты, кнопка связи через Telegram-бота.
- `bot/` — Telegram-бот: пересылает сообщения владельцу, принимает ответы через Reply, в режиме «занят» отвечает через ИИ.

## Сайт

Открыть: https://gffrgoogle.github.io/dreamx8801/

Сайт статический, без внешних библиотек. Чтобы изменить цены, услуги или ссылки — правь `index.html`.

Ссылка на бота сейчас ведёт на `https://t.me/DreamX8801Bot`. Она заработает после создания бота с этим username в @BotFather и запуска `bot/bot.js`.

## Запуск бота

Инструкция и переменные окружения — в [`bot/README.md`](bot/README.md).

Коротко:

1. В @BotFather создай бота с username `DreamX8801Bot`.
2. Узнай свой chat_id командой `/id` у бота или через @userinfobot.
3. Запусти `bot/bot.js` на Node.js 18+ (подойдёт бесплатный Bothost, 1 бот, long polling) с переменными:
   - `BOT_TOKEN`
   - `OWNER_CHAT_ID`
   - `AI_API_URL`, `AI_API_KEY`, `AI_MODEL` — для ИИ-ответов в режиме «занят»

Команды владельца в Telegram:

- `/busy` — включить/выключить режим «занят»
- `/status` — состояние
- Reply на пересланном сообщении — ответ клиенту

## Проверка

```powershell
# тест бота
cd bot
node --test test/bot.test.js

# проверка сайта
multitool-node --skill websites site.cjs check index.html
```
