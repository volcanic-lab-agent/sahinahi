# SahiNahi

An Indian take on Rotten Tomatoes. Every review is marked **Sahi** (fresh, positive) or **Nahi** (rotten, negative), and a title's score is the percentage of Sahi reviews.

**Live:** https://projects.volcanic-lab.com

## Features
- Homepage with a featured pick, Top 10 this week, New releases, Popular by language, Certified Sahi and Series rails (no title shown more than twice)
- Title pages: poster, cast, director, language, release date, genres, runtime or seasons, platform, synopsis, **critic Sahi%** and **audience Sahi%** with counts
- Search (title, cast, director) and filters by language, genre and type (movies or shows), plus sorting; filters live in the URL, so links and the back button work
- Accounts (sign up, log in, log out). Signed-in users rate a title Sahi or Nahi with an optional short review (280 characters). The audience score updates immediately, and users can change their rating
- **Certified Sahi** badge only when critics are at 85% or more, the audience at 80% or more, and there are at least 5 critic reviews
- Responsive on phones, tablets and laptops: bottom tab bar and filter sheet on phones, sticky header with live search suggestions on larger screens; keyboard accessible, with screen-reader announcements for score changes
- Real poster art for 21 titles; poster-led carousels and blurred-poster hero backdrops
- 23 real Indian titles (2019-2025) across Hindi, Tamil, Telugu, Malayalam, Kannada, Bengali and Marathi, including OTT series
- About 160 real published critic reviews, 6 to 8 per title, each linked and marked Sahi or Nahi

## Run it
Requires Node.js 20 or later. There are no dependencies and nothing to install.

```
node server.mjs            # http://127.0.0.1:8931
PORT=3000 node server.mjs  # another port
```

Settings (environment variables):
- `PORT` and `HOST` set where the server listens
- `DATA_DIR` sets where `db.json` is stored (default `./data`)
- `ORIGIN` limits POST requests to your site's origin
- `INSECURE_COOKIE=1` lets you test over plain http

## How it works
- `server.mjs` is a single-file Node HTTP server. It provides a JSON API and serves `public/`.
- Data is kept in a JSON file and written atomically.
- Passwords are hashed with scrypt and a per-user salt. Sessions use HttpOnly, SameSite cookies.
- Logins and ratings are rate-limited, and the server sends a strict Content-Security-Policy.
- `public/` is the vanilla JavaScript frontend with no framework: `app.js` handles routing and views. Posters are served from `posters/<id>.jpg` when present; `poster.js` draws a typographic stand-in for titles without one.
- `seed/titles.json` holds the seeded titles. `tools/build-seed.mjs` regenerates it from `seed/titles.source.json`, `seed/new-titles.json` and `seed/critics.json`.

| Endpoint | Purpose |
|---|---|
| `GET /api/titles?q=&lang=&genre=&type=&sort=&certified=1` | list and filter titles |
| `GET /api/titles/:id` | title details, critic reviews and audience reviews (`audience.exact` gives the score to one decimal) |
| `POST /api/titles/:id/rate` `{verdict:"sahi"/"nahi", text}` | rate a title (requires login) |
| `POST /api/signup`, `/api/login`, `/api/logout`, `GET /api/me` | accounts |

## Data note
Title facts (cast, directors, dates, runtimes) were checked against Wikipedia and other public sources. The **critic Sahi%** is calculated from the linked published reviews in `seed/critics.json`. Each review is marked Sahi or Nahi from its overall verdict, or from its star rating where it has one (3/5 or higher counts as Sahi). The one-line summaries are our own words; no review text is copied. The **starting audience counts** are demo data, set to roughly match each title's audience reception (40 to 150 ratings per title, so a single new rating visibly moves the score). Every rating posted on the site is real and counts toward the audience score.

## Posters
The poster images in `posters/` are small copies (400 px wide) of each title's poster as shown in its English Wikipedia infobox. They are used only to identify the titles; the rights belong to the films' and shows' owners. Sources are listed in `posters/SOURCES.md`. Panchayat and The Family Man have no portrait poster on Wikipedia, so the app draws a typographic stand-in for them.

## License
MIT for the code. Poster images are not covered by the MIT license (see Posters).
