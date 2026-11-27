# Твои планы · EventFlow

Веб-планировщик с личным календарём, расписанием КАИ, напоминаниями, импортом и экспортом iCalendar.

## Локальный запуск

Используйте Node.js 22 или новее. Выполните `npm ci` и `npm run dev`. Без облачной конфигурации события сохраняются в браузере. Сборка для публикации создаётся командой `npm run build`.

## Облачное подключение

Перед развёртыванием скопируйте `.env.example` в `.env.local` и заполните адрес проекта Supabase и его публичный ключ. Серверные ключи хранятся в настройках Supabase Edge Functions. Для нового проекта примените миграции из `supabase/migrations` по порядку, подставив свой идентификатор вместо `YOUR_PROJECT_REF` в миграции фоновых уведомлений.

Укажите основной адрес приложения в `ALLOWED_ORIGIN`. При наличии второго адреса задайте `SECONDARY_SITE_ORIGIN`. Настройте адреса перенаправления и шаблоны писем из `supabase/templates` в Supabase Auth. Для Google Calendar укажите `GOOGLE_CLIENT_ID` и `GOOGLE_CLIENT_SECRET` в серверных секретах. OAuth callback: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/google-calendar`. Для Web Push и шифрования используйте Vault или серверные переменные, перечисленные в функциях.

Для публикации через Sites добавьте ID своего проекта в `.openai/hosting.json`.
