# TestFlight

The workflow `.github/workflows/testflight.yml` signs the app and uploads it to TestFlight. It is off until step 8. It has never run: the first run is its test.

## What it costs
- Apple Developer Program: 99 USD per membership year.
- GitHub's Mac runners: free for a public repository. Expo: no change.
- Apple states no approval time. Many get it within a few days; some report weeks. Apple may ask for photo ID.

## What the owner creates or types (names only here; never put a value in the repo, an issue or a chat)
1. Enroll as an individual at developer.apple.com/programs/enroll, with an Apple Account that has two-factor authentication.
2. Accept the agreements Apple shows in the developer account and in App Store Connect.
3. Developer account → Certificates, Identifiers & Profiles → Identifiers → + → App IDs → App, explicit bundle ID `top.jobadabra.phone`.
   If Apple says it is not available, the free team that signed the cable builds may still hold it. Stop and ask; do not change the ID.
4. App Store Connect → Apps → + → New App: iOS, name `Jobadabra` (must be free on the App Store), primary language, that bundle ID, SKU `jobadabra-phone`.
5. App Store Connect → Users and Access → Integrations → App Store Connect API: Request Access (Account Holder), then Team Keys → +,
   name `GitHub TestFlight`, access **Admin** (why, and a narrower way, below). Download the `.p8` file: Apple offers it once.
6. App Store Connect → the app → TestFlight → Internal Testing → +: a group with yourself, automatic distribution on.

7. GitHub → jobadabra-phone → Settings → Environments → New `testflight`, deployment branches: `main` only.
   Secrets: `ASC_KEY_P8` (the whole file's text), `ASC_KEY_ID`, `ASC_ISSUER_ID`. Variable: `APPLE_TEAM_ID` (Membership details → Team ID).
8. Settings → Secrets and variables → Actions → Variables → repository variable `TESTFLIGHT` = `on`.
9. Actions → TestFlight → Run workflow.
10. iPhone: delete the old Jobadabra app, install Apple's TestFlight app, accept the invitation, install Jobadabra.

## Why the key needs Admin, and the narrower way
The workflow signs with Apple's cloud-managed distribution certificate, so no certificate or private key is ever made or stored by us.
- Apple: [cloud-managed certificates](https://developer.apple.com/help/account/certificates/cloud-managed-certificates/) are managed by the Account Holder or Admin;
  people with a lesser role need an [extra permission](https://developer.apple.com/documentation/appstoreconnectapi/userrole) to sign with them.
- An API key gets only a role, no extra permission. That a key below Admin fails at the signing step is what developers report
  ([Apple's forum](https://developer.apple.com/forums/thread/698117), [a write-up](https://kobersky.eu/post/ios-ci-cloud-signing-admin-key)); Apple's pages do not say it outright, and we have not tried it.

A lesser role would do if the certificate is made once by hand: the owner makes an Apple Distribution certificate and an App Store provisioning profile on the developer site,
and the workflow signs with those instead. The key then only uploads, which [Apple allows](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds) for App Manager or Developer.
The price: the certificate's private key and the profile become two or three more GitHub secrets, both have to be renewed about once a year, and the `upload` job has to be changed.
A leaked App Manager or Developer key can do far less than an Admin one. This workflow is written for the Admin key; say which you want before step 5.

## After a merge
- A JavaScript change still reaches the phone by itself (`phone-updates.yml`): loaded at one start, used at the next.
- A new build is made by itself when a merge touches `app.json`, `app.config.js`, `package.json`, `package-lock.json` or `modules/`, and on the 1st of each month.
  TestFlight installs it by itself if "Automatic Updates" is on for the app there.
- A build stops after 90 days, so the monthly one matters. GitHub switches schedules off in a public repository after 60 days without activity: then run it by hand.

## The App Store version
Repository variable `STORE_BUILD` = `on` makes TestFlight build the version meant for the App Store: it lends no mobile data (the module is taken out) and takes no updates.
It is still marked internal-only; lifting that is a separate step on the owner's word.

## Pairing again
A paid team has another Team ID than the free one. The iPhone keeps Keychain items per team, so the new app cannot read what the cable build stored: the connection to the computer
has to be made again (remove the old iPhone in the desktop app). Updates and new TestFlight builds after that keep it.

## Limits
- The key can manage the whole Apple team. Only the `upload` job gets it, on a fresh machine that runs no package or repository script.
  That does not make the app itself safe from a bad package: what the `build` job compiled is what gets signed and uploaded.
- Internal testing only (the upload is marked so): no Apple review. Before anyone else gets the app, updates must be signed (`app.config.js`).
