# IPU IELTS Power Up

Source repository for the IPU IELTS Power Up web app. The app is hosted as a Sites project and uses Supabase for authentication, application data, Storage, and server-side functions.

## Source of truth

- `public/app/` contains the learner, teacher, academic, and advisor application.
- `app/`, `worker/`, `build/`, and the root config files provide the Sites/Vinext hosting shell.
- `supabase/migrations/` contains ordered database migrations; apply them to the intended Supabase project in order and review each migration before running it.
- `supabase/functions/` contains Edge Functions.
- `supabase/seeds/` and `supabase/templates/` contain demo/setup SQL, not production credentials.
- `.openai/hosting.json` identifies the existing Sites project. Keep its project ID unchanged when working with this hosted Site.

The `main` branch is the canonical working source. Do not use dated handoff archives, nested checkout folders, `dist/`, or dependency folders as source of truth; those are backups or generated/local artifacts.

## Local development

Prerequisite: Node.js `>=22.13.0`.

```bash
pnpm install
pnpm dev
```

For a production build:

```bash
pnpm build
```

The package manifest also defines `npm run lint` and `npm test`. Run them when requested or when preparing a change that needs those checks.

## Supabase configuration

Copy `.env.supabase.example` to a local ignored env file and fill in the project URL and publishable/anon key for the intended Supabase project. Never commit actual credentials, service-role keys, access tokens, private keys, or `.env*` files. Production runtime values are managed separately in the hosting environment.

SQL changes belong in new, timestamped migration files under `supabase/migrations/`; preserve existing migration history. Edge Function secrets must be configured in Supabase, not hard-coded in source.

## Before publishing source changes

1. Review `git status` and the full diff; include intended source, assets, migrations, and functions.
2. Keep generated output, local checkouts, dependencies, local env files, and credentials out of Git.
3. Confirm migrations are documented and ordered, then run the checks appropriate to the change.
4. Push the exact commit intended for the hosted Site before saving/deploying a new Site version.

## Deploy bằng GitHub Pages (không phụ thuộc GPT)

Workflow `.github/workflows/pages.yml` tự đóng gói `public/app` và deploy mỗi khi có commit mới trên `main`.

Thiết lập một lần:
1. Settings > Pages > Source: **GitHub Actions**.
2. Settings > Secrets and variables > Actions > tab **Variables**: thêm `SUPABASE_URL` và `SUPABASE_PUBLISHABLE_KEY` (khoá publishable, không phải service-role).
3. Địa chỉ web: `https://ieltspowerup-png.github.io/IPU-homework-web/app/`.
4. Supabase: Authentication > URL Configuration, đặt Site URL và thêm Redirect URL theo địa chỉ trên; hàm `ipu-google-drive` cần biến `IPU_SITE_ORIGIN=https://ieltspowerup-png.github.io/IPU-homework-web/` và được deploy lại.

`public/app/auth-config.json` được workflow tạo lúc build, không commit vào repo.
