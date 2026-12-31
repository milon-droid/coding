# Тарелка

Счётчик калорий по фото для Android 8.0 и новее. Интерфейс на русском, дневник хранится на телефоне.

- **Фото еды.** С ключом Claude, Gemini, OpenAI (или совместимого сервера) либо LogMeal. Без ключа работает офлайн-модель на 330+ блюд, прежде всего казахских, среднеазиатских и домашних. Исправленные блюда она запоминает.
- **Проверка перед записью.** Граммы, вероятный диапазон, уточнение словами, доля съеденного, снимок остатков.
- **Штрихкоды** через Open Food Facts, справочник на 200+ продуктов, этикетки, избранное.
- **Норма, вода, вес, графики**, подбор еды под остаток, копия и таблица для Excel.

## Сборка

Нужны Node 24, JDK 21 и Android SDK 37.

```bash
npm ci
npm test                  # типы и модульные тесты
npm run build && npx cap sync android
cd android && ./gradlew assembleRelease
```

Для своей подписи задайте `TARELKA_KEYSTORE` (путь) и `TARELKA_KEYSTORE_PASSWORD`, имя ключа `tarelka`. Без них APK подписывается отладочным ключом.
Новая версия ставится поверх старой, только если подписана тем же ключом. **Ключ в репозитории не хранится.**

Проверка интерфейса: `npx vite preview --port 4179`, затем `node tests/e2e/flow.cjs http://127.0.0.1:4179/ photo.jpg /tmp/shots` (нужен Playwright).

## Устройство

| Папка | Что внутри |
| --- | --- |
| `src/lib/ai.ts` | Платные сервисы: запрос, схема ответа, проверка границ |
| `src/lib/offline.ts`, `src/lib/rank.ts` | Модель на устройстве (LiteRT), выбор блюда, память исправлений |
| `src/data/dishes.ts` | Список узнаваемых блюд. После правки пересобрать `ml/build.py` |
| `src/lib/nutrition.ts` | Норма, суммы, подбор еды |
| `src/data` | Справочник: усреднённые значения, составлены вручную и сверены по формуле 4/9/4 |
| `ml/` | `export.py` — модель в tflite, `features.py` — вектора фото, `build.py` — обучение и сборка, `report.json` — точность |

Ключи API лежат в хранилище приложения без дополнительного шифрования. Они не попадают в копию дневника и облако Android.

## Лицензии

| Компонент | Лицензия |
| --- | --- |
| Open Food Facts | ODbL, нужна ссылка на источник |
| SigLIP 2 (Google), LiteRT, Claude SDK | Apache 2.0 |
| [Central Asian Food Scenes Dataset](https://huggingface.co/datasets/issai/Central_Asian_Food_Scenes_Dataset), ISSAI | CC BY 4.0 |
| [Central Asian Food Dataset](https://huggingface.co/datasets/issai/Central_Asian_Food_Dataset), ISSAI | На сайте института CC BY 4.0, на Hugging Face CC BY-NC 4.0; считаем некоммерческой |
| Food-101 | Фото принадлежат авторам, разрешено исследовательское использование. **Перед продажей приложения модель нужно переобучить без Food-101 и Central Asian Food Dataset** |
| Capacitor, Preact, zxing-wasm | MIT |
| Golos Text | OFL 1.1 |
