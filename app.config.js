// app.json, plus what depends on the build: automatic updates (expo-updates, from Expo's own service).
// An update is looked for at the start and used at the NEXT start (Expo's default), so nothing reloads the app while a form is open; no code of ours may call reloadAsync.
// An update only reaches a build with the same native parts (`fingerprint`). A test build takes none: a normal update would replace its screens.
// Condition (owner, 24 Dec 2026): updates are not signed on Expo's free plan, so before this app goes to anyone but the owner they must be signed, or come from our own server.
const TEST = ['EXPO_PUBLIC_EXAMPLE', 'EXPO_PUBLIC_SITE'];
// The store build (EXPO_PUBLIC_STORE=1) takes no update either: ours are not signed. It also lends no mobile data (FormFlow.js, tools/store-strip.sh).
const STORE = 'EXPO_PUBLIC_STORE';

module.exports = ({config}) => {
  const id = config.extra?.eas?.projectId, on = !!id && ![...TEST, STORE].some(name => process.env[name]);
  return {...config, runtimeVersion: {policy: 'fingerprint'},
    updates: on ? {enabled: true, url: `https://u.expo.dev/${id}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0, requestHeaders: {'expo-channel-name': 'preview'}} : {enabled: false}};
};
