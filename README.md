# Jobadabra for iPhone

A form our servers filled and keep open for its person opens here, and the employer's site is reached through this phone's mobile data while the form is on the screen.

```
employer <-- TCP, mobile data only -- this app <== one WebSocket, many connections ==> egress floor <-- the browser on our servers
                                      this app shows the site's own phone page (jobadabra-web website/public/ready-form.js)
```

| Part | File |
|---|---|
| The app's shell | `App.js` |
| Screens before and around the form | `FormFlow.js` |
| Focus, Jobs and Applying, from the computer's locked copy | `screens/`, `lib/copy.mjs`, `lib/lists.mjs` |
| Beside it, while the computer is away: what Always on found (new jobs, what new e-mails meant), asked from our site at most once a minute, held in memory only | `lib/connection.mjs` (`seeLive`), `lib/copy.mjs` (`liveOf`) |
| The same with made-up jobs (example build, or "See an example") | `lib/example.mjs` |
| Connecting to the person's computer | `screens/Connect.js`, `lib/connection.mjs`, `lib/pair.mjs` |
| The same lists read from our server's store, when the site offers it (else the locked copy) | `lib/store.mjs` |
| For an account moved to the one live database (our site says `moved`): only our server is read, Save and Dismiss are written there, the last answer is kept for no internet | `lib/connection.mjs` (`change`, `act`), `lib/store.mjs` |
| This phone's keys, in the Keychain, and the locked copy in a protected file | `modules/phone-keys/`; its crypto against the computer's: `test/sealing/` |
| The camera that reads the computer's code | `modules/code-scanner/` |
| The link and the site's calls | `lib/site.mjs` |
| The connection, made again after a drop | `lib/relay.mjs` |
| The wire format, public addresses only, the data limit | `lib/frames.mjs`, `lib/allowed.mjs`, `lib/phone-end.mjs` |
| Sockets that use mobile data only | `modules/mobile-socket/` |

- Tests: `npm test`.
- Put it on an iPhone (Xcode, the phone on a cable with Developer Mode on): `APPLE_TEAM=<team id> npm run phone`. A free Apple account's build works for 7 days; from two days before its end the start screen says so. If the iPhone says "Untrusted Developer" on opening it: Settings → General → VPN & Device Management, tap your Apple ID, Trust. Expo Go cannot run it: it has its own native module.
- After that, every merge to `main` updates that phone by itself (`.github/workflows/phone-updates.yml`): it loads the update at a start and uses it at the next one. A merge that changes native parts needs a new install by cable (or a new TestFlight build); the run's summary says so. Updates are not signed on Expo's free plan: they must be, or come from our own server, before anyone but the owner gets the app (`app.config.js`).
- Made-up jobs on the three screens, for a try: `EXPO_PUBLIC_EXAMPLE=1 APPLE_TEAM=<team id> npm run phone`. A press on the line under a screen's title shows its next state: list, empty, loading, offline. A normal build starts with connecting, then shows the person's own lists.
- Connecting needs our site's `PHONE_COPY` and the desktop app's side. The steps, byte for byte: `lib/pair.mjs` and jobadabra-web `docs/superpowers/specs/2026-12-24-phone-copy-design.md`. The made-up pair in `test/connect.test.mjs` is the check for both apps.
- `assets/icons/` are the desktop's icons (jobadabra `desktop/renderer/icons.js`) as pictures at 1x, 2x and 3x, coloured by `screens/theme.js`.
- CI (`.github/workflows/ci.yml`, called by `pr-checks.yml`): the tests and an unsigned iPhone build on every pull request and on main. Delivery through TestFlight is prepared and off until there is a paid Apple Developer account: `docs/testflight.md`.
- It works only while it is on the screen: iOS closes its connections in the background.
- `lib/frames.mjs`, `lib/allowed.mjs` and `lib/phone-end.mjs` also stand in jobadabra-web `ops/hosted/ready-fill/phone/`, the other end of the same wire: a change of the format goes to both, the site first.
- The site's switches: `READY_PHONE` (the phone page) and `READY_PHONE_NET` (this app). Design: jobadabra-web `docs/superpowers/specs/2026-12-23-phone-network-design.md`.
