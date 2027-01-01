# Band PWA updates

Experiment stable install URL:

https://raw.githack.com/mosabry10/band/experiment-edits/index.html

Do not install from a commit-pinned raw.githack URL. A commit URL is a different
service-worker scope, so later commits cannot update that installed app.

Every release must, in one commit:

1. Bump the unified asset version everywhere.
2. Bump `CURRENT_VERSION` in `app-extras.js`.
3. Bump `version` in `version.json` to the same value.
4. Bump the service-worker cache name in `sw.js` and the version marker
   comment at the top of `css/base.css`.
5. Push to `experiment-edits`.

Installed apps check on open, on return to the app, when back online, and every
5 minutes. They call `registration.update()` with `updateViaCache: "none"` and
fetch `version.json` from raw.githubusercontent.com with `cache: "no-store"`
(githack branch files are CDN-cached for minutes and ignore query strings;
jsDelivr branch files are cached up to 12 hours, so neither is the version
source of truth). When a newer version exists, the app silently waits until
`app-extras.js`, `sw.js`, and `css/base.css` on the stable URL all contain
that version, then clears caches, activates the waiting service worker, and
reloads the same stable URL automatically once it is safe (no open modal, no
unsaved input). No tap, no reinstall, and no new link are ever needed after
the one-time move to the stable URL. After each push, purge the githack cache
for index.html, admin.html, sw.js, app-extras.js, and changed assets:
`curl -X DELETE 'https://raw.githack.com/purge?url=<stable file URL>'`.

The installed window title bar is white (`theme_color` and `theme-color` are
`#ffffff`). Browser window controls remain the real controls: back, refresh,
Uninstall, minimize, maximize, and close.
