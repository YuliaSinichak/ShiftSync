# Як запустити ShiftSync (без Docker)

Використовуємо **хмарний Supabase** (безкоштовний план). Docker і локальний `supabase start` не потрібні.

## Що потрібно мати
- Node.js 20+ (`node -v`)
- Акаунт на supabase.com (можна через GitHub)
- Це все. Supabase CLI необов'язковий.

## Крок 1. Створити проєкт Supabase
1. supabase.com → **New project** → назва `shiftsync`, регіон Frankfurt (або найближчий), придумайте пароль бази (збережіть його в менеджері паролів).
2. Зачекайте 1–2 хвилини, поки проєкт створиться.

## Крок 2. Створити таблиці
1. У проєкті відкрийте **SQL Editor** → **New query**.
2. Вставте весь вміст файлу `supabase/migrations/20261220120000_init.sql` → **Run**. Має бути `Success`.

## Крок 3. Вимкнути підтвердження пошти (для демо і розробки)
**Authentication → Sign In / Providers → Email** → вимкніть **Confirm email** → Save.
Інакше новий користувач не зможе увійти, поки не перейде за посиланням із листа.

## Крок 4. Демо-дані (необов'язково, але потрібно для відео)
У **SQL Editor** вставте вміст `supabase/seed.sql` → **Run**. З'являться 6 вигаданих людей, заклад «Кавʼярня «Зерно»», зміни й запити. Запускати **один раз** (повторний запуск дасть помилку про дублікати).

Акаунти (пароль для всіх `demo-password-2026`):
- роботодавець: `manager@shiftsync.test`
- працівники: `marta@`, `oleh@`, `iryna@`, `danylo@`, `sofia@shiftsync.test`
- код запрошення закладу: `C0FFEE26`

> Ці акаунти створюються з простим паролем. Не запускайте seed у проєкті з реальними користувачами, а після демо видаліть їх або змініть паролі.

## Крок 5. Ключі
**Project Settings → API Keys** (у старішому інтерфейсі — **API**). Знадобиться:
- Project URL
- Publishable key (або legacy `anon` key)
- Secret key (або legacy `service_role` key) — **таємний**, нікому не показувати і не комітити

Створіть файл `shiftsync/.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=вставте_ключ_без_пробілів
SUPABASE_SERVICE_ROLE_KEY=вставте_ключ_без_пробілів
INTEGRATION_SECRET=вставте_випадковий_рядок
```

Правила: без `<>`, без пробілів навколо `=`, без порожніх рядків-значень. Якщо значення містить незвичні символи, візьміть його в лапки.

Згенерувати `INTEGRATION_SECRET`: `openssl rand -hex 32`. Той самий рядок потім вставляється в n8n як заголовок `x-shiftsync-secret`.
`N8N_PUBLISH_WEBHOOK_URL` можна залишити порожнім, поки n8n не готовий: усе інше працює без нього.

## Крок 6. Запуск
```bash
cd shiftsync
npm install
npm run dev
```
Відкрийте http://localhost:3000. Для телефона в тій самій Wi-Fi мережі: `http://<IP-вашого-компʼютера>:3000` (може знадобитися `npx next dev -H 0.0.0.0`).

## Крок 7. Швидка перевірка
1. Увійдіть як `manager@shiftsync.test` → **Графік** → перейдіть на **наступний тиждень** → **Скласти** → побачите чернетку й, можливо, непокриті зміни.
2. **Опублікувати**.
3. Вийдіть, увійдіть як `marta@shiftsync.test` → на головній її зміни, у «Сповіщеннях» запис про графік.

## Перевірити, що все в порядку (необов'язково)
```bash
npm test          # тести алгоритму
npm run lint
npm run build
```

## Telegram / n8n
Готові workflow і покрокова інструкція (бот у BotFather → тунель → n8n → імпорт): [n8n/README.md](n8n/README.md).

## Деплой (щоб показати в відео не з localhost)
1. Залийте проєкт на GitHub (без `.env.local`; він у `.gitignore`).
2. vercel.com → **Add New → Project** → оберіть репозиторій, **Root Directory** = `shiftsync`.
3. У **Environment Variables** додайте ті самі 4–5 змінних із кроку 5 і `TZ=Europe/Kyiv`.
4. Supabase → **Authentication → URL Configuration**: Site URL = адреса з Vercel.

## Типові проблеми
| Проблема | Що робити |
|---|---|
| `Invalid API key` або порожні дані | Перевірте URL і ключі в `.env.local`, перезапустіть `npm run dev` |
| Після реєстрації не пускає | Вимкніть **Confirm email** (крок 3) |
| Seed падає з `duplicate key` | Він уже запускався. Для чистого перезапуску: **Authentication → Users** видаліть демо-користувачів, потім `delete from public.workplaces;` і запустіть seed знову |
| У новому користувачеві не видно змін | Він має бути в закладі: працівник вводить код `C0FFEE26` на кроці онбордингу |
| «Сьогодні» зсунуте на годину | Задайте `TZ=Europe/Kyiv` |

## Про Docker
Проєкт його не використовує. Помилка Docker Desktop (`e2fsck ... filesystem size`) означає пошкоджений диск віртуальної машини Docker; на ShiftSync вона не впливає. Якщо захочете виправити: Docker Desktop → Troubleshoot → **Clean / Purge data** (видалить усі ваші контейнери й образи).
