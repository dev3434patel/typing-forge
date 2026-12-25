# Getting started

## Run the web app

You need [Node](https://nodejs.org/) 22.12 or newer, with npm 10 or newer.

```sh
git clone https://github.com/dev3434patel/typing-forge.git
cd typing-forge
npm ci
npm run dev
```

Open <http://localhost:8080>. Tests, lessons, adaptive practice, bot races, games, statistics and classrooms on one device all work. The terminal shows proxy errors for `/api` until a PHP server is running. They are harmless.

Accounts, friends, races with other people, Arena and rankings need the server.

## Run the full app

You also need PHP 8.2 or newer with `pdo_mysql`, `intl` and `mbstring`, and MySQL 8 or MariaDB 10.4 or newer.

1. Create an **empty** database using `utf8mb4_unicode_ci`.
2. Copy `backend/config.example.php` to `backend/config.php`. Fill in the database details and an `app_key`, made with `php -r "echo bin2hex(random_bytes(32));"`. Git ignores this file.
3. Create the tables:
   ```sh
   php backend/bin/install-schema.php --config=backend/config.php --database=sparowtype --install
   ```
   This refuses a database that is not empty. For an existing one, use `backend/bin/migrate-schema.php` and never import `schema.sql` again.
4. Start the API, and the web app in a second terminal:
   ```sh
   npm run backend:dev
   npm run dev
   ```

The API listens on port 8081 and the web app passes `/api` to it. The [PHP guide](PHP_XAMPP_SETUP.md) covers phpMyAdmin, database rights and hosting.

## Settings

Every setting has a default, so you do not need a `.env` file. [.env.example](../.env.example) lists the build settings.

| Setting | Use |
| --- | --- |
| `VITE_API_BASE_URL` | Address of the API. `disabled` builds a guest-only app. |
| `VITE_ADSENSE_DISABLED` | `true` removes all advertising code. |
| `SPAROWTYPE_SITE_URL` | The public address, used for the sitemap and links. |

**Hosting your own copy?** Set `VITE_ADSENSE_DISABLED=true`, or use your own AdSense ID. The defaults belong to SparowTyping. Values starting with `VITE_` are visible to every visitor.

## Build

| Command | Result |
| --- | --- |
| `npm run build` | Web app for use with the PHP server |
| `npm run build:vercel` | Web app without a server, for Vercel |
| `npm run build:pages -- --repository owner/name` | The same for GitHub Pages |
| `npm run build:hosting` | Folder to upload to PHP hosting |
| `npm run build:toolkit` | The `@sparowtype/core` package |
