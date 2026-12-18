# Ticklist

A to-do list web app with user accounts, built by Wonders Tech Crew for the ATF AI Challenge team warmup.

**Use it at https://ticklist-azure.vercel.app**

## What it does

- Sign up with a name, email and password, then sign in and out. You stay signed in for 30 days, or until you sign out.
- Create, rename and delete lists. Deleting a list asks you to confirm first.
- Add, edit, tick off, untick and delete items. Done items are struck through and move to the bottom.
- See how many items are open on each list.
- Use the same lists from any browser or device, on a phone or a computer.
- Switch between light and dark mode. It starts with your device's setting and remembers your choice in that browser.

From the optional goals, it also has All, Open and Done filters, a button that clears done items, dark mode, keyboard and screen-reader support, and automated tests.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.12 or later. You don't need to install a database.

```
npm install
npm start
```

Open http://localhost:3000 and create an account. Your data is kept in the `data` folder. Delete that folder to start again.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the app and restarts it when the code changes |
| `npm test` | Runs the tests with a temporary database |
| `npm run seed` | Creates the account set in `.env`, with two sample lists. If the account exists, it is replaced |

The settings are optional and are explained in [.env.example](.env.example). Copy it to `.env` to change them.

## How it is built

| Part | What it uses |
| --- | --- |
| Server | Node.js and Express 5 |
| Database | PostgreSQL in production. On your computer, [PGlite](https://pglite.dev), which is PostgreSQL running inside Node |
| Pages | HTML, CSS and JavaScript, with no framework and no build step |
| Hosting | Vercel for the app and Neon for the database |

Where to find things:

- `src/app.js` puts the app together: security headers, pages, API and error messages.
- `src/auth-routes.js` and `src/list-routes.js` hold the API.
- `src/schema.js` defines the tables. They are created when the app starts.
- `public/assets/app.js` runs the lists page. `styles.css` and `shapes/` beside it hold the design.
- `server.js` starts the app on an ordinary server, and `api/index.js` starts it on Vercel.

## How it keeps data safe

- **Passwords** are stored only as salted scrypt hashes.
- **Sessions** use a random token in a cookie that scripts can't read and that is sent only over HTTPS in production. The database stores a hash of the token.
- **Other people's data:** every query on lists and items includes the signed-in user's id. Asking for someone else's list gets the same "doesn't exist" answer as a made-up address. `tests/lists.test.js` tries each way of reading or changing another person's data.
- **Password guessing** is limited to 10 tries per account from one address every 15 minutes.
- **Other websites** can't make changes through a signed-in visitor's browser. The server checks where each change came from, and the cookie is `SameSite=Lax`.
- **Text people type** is never treated as HTML, and the content security policy blocks scripts from anywhere else.

## Put it online

1. Create a PostgreSQL database, for example on [Neon](https://neon.tech).
2. Import this repository into Vercel. `vercel.json` has the settings it needs.
3. Set `DATABASE_URL` in the Vercel project, then deploy. The tables are created on the first visit.

It also runs on any host that can run `npm start`. Set `NODE_ENV=production` and `DATABASE_URL`, and set `TRUST_PROXY=1` if the host puts a proxy in front of the app.

The typeface is [Jost](https://indestructibletype.com/Jost.html), used under the SIL Open Font License in `public/assets/fonts/LICENSE.txt`.

## Known issues

- There is no password reset, so someone who forgets their password can't get back in.
- Email addresses aren't verified.
- Sign-up says when an email is already registered, so it can be used to check whether someone has an account.
- A change made on another device appears when you reload or come back to the tab, not while you are looking at it.
- The first visit after a quiet period can take a few seconds while the host and database start up.
