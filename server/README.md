# Общий ИИ для всех

Ключ Google лежит на маленьком бесплатном сервере. В приложении его нет, поэтому никто его не достанет.

1. Зайдите на https://aistudio.google.com/apikey и создайте ключ. Никому его не показывайте.
2. Зарегистрируйтесь на https://dash.cloudflare.com (бесплатно, карта не нужна).
3. Workers & Pages → Create → Hello World → Deploy.
4. Edit code: сотрите всё, вставьте содержимое файла `worker.js` из этой папки, нажмите Deploy.
5. Settings → Variables and Secrets → Add: тип Secret, имя `GEMINI_KEY`, значение — ключ из шага 1. Deploy.
6. Откройте адрес сервера (вида `https://имя.workers.dev`). Должно быть написано «Сервер работает».
7. Адрес пропишите в `updates/latest.json`, в поле `"ai"`. Он появится у всех без новой версии. Уберёте поле — ИИ выключится у всех.

Бесплатный лимит Google общий на всех. Когда он кончится, приложение узнаёт еду само, на телефоне.
Google требует, чтобы пользователям было 18 лет. Фото на бесплатном тарифе он может хранить и просматривать.

Собрать `worker.js` заново: `cd tarelka && npx esbuild ../server/worker.ts --bundle --format=esm --charset=utf8 --outfile=../server/worker.js`
