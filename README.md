# Fork Search

GitHub repo search. Every result has a **Forks** dropdown (loads that repo's forks, most-starred first, with "Load more"). A checkbox adds a section for **forks of deleted repos**.

One shared UI in `www/`, wrapped for both platforms.

## Quickest way
Open `ForkSearch-standalone.html` in any browser (Windows or Android). On Android Chrome: menu > Add to Home screen.

## Real apps
- **Windows .exe**: install Node 20+, double-click `build-windows.bat` > `windows\dist\ForkSearch-1.0.0.exe` (portable, no installer).
- **Android .apk**: install Node 20+, JDK 17, Android SDK, run `build-android.bat` > `android\android\app\build\outputs\apk\debug\app-debug.apk`. Sideload it (allow "install unknown apps").
- **No local toolchain**: push this folder to a GitHub repo. The workflow in `.github/workflows/build.yml` builds both and attaches them as Actions artifacts (ForkSearch-Windows, ForkSearch-Android).

## Settings (gear icon)
Paste an optional GitHub token (no scopes) to raise rate limits. Stored on-device only.

## About the "deleted repos" checkbox
GitHub's API cannot list deleted repositories. Best-effort approach:
1. If you search `owner/repo` and it 404s, it's treated as deleted: shows a Wayback Machine link and finds forks that kept the repo's name.
2. Otherwise it searches forks by name and keeps those whose recorded parent/source no longer exists.

If GitHub already re-parented the forks after the deletion, they look like ordinary forks and won't be flagged. Use a token; this mode makes many API calls.

## Sign in
The app ships with its GitHub OAuth Client ID (public, not a secret; see `CLIENT_ID` in `www/app.js`). Tap "Sign in with GitHub", enter the shown code at github.com/login/device, done. Or continue as guest. Sign-in works in the Windows and Android apps only (GitHub blocks login calls from browser tabs).

## Web version (GitHub Pages)
`docs/` is a copy of `www/` and is what GitHub Pages serves. After editing `www/`, run `rm -rf docs && cp -r www docs`.
Login for the web version goes through the Cloudflare Worker in `worker/` (see `worker/worker.js`). Set its URL in `LOGIN_URL` in `www/app.js`.
