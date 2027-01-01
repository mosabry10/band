# Band PWA updates

Experiment stable install URL:

https://raw.githack.com/mosabry10/band/experiment-edits/index.html

Do not install from a commit-pinned raw.githack URL. A commit URL is a different
service-worker scope, so later commits cannot update that installed app.

Every release must, in one commit:

1. Bump the unified asset version everywhere.
2. Bump `CURRENT_VERSION` in `app-extras.js`.
3. Bump `version` in `version.json` to the same value.
4. Bump the service-worker cache name in `sw.js`.
5. Push to `experiment-edits`.

Installed apps check on open, on return to the app, when back online, and every
15 minutes. They call `registration.update()` with `updateViaCache: "none"` and
fetch `version.json` with `cache: "no-store"`. When a newer version exists, the
app shows an update banner. Tapping update activates the waiting service worker
and reloads once, or navigates to the stable URL if no worker is waiting. No
reinstall and no new link are needed after the one-time move to the stable URL.

The installed window title bar is white (`theme_color` and `theme-color` are
`#ffffff`). Browser window controls remain the real controls: back, refresh,
Uninstall, minimize, maximize, and close.
