#!/bin/sh
# The store build only (EXPO_PUBLIC_STORE=1): takes the module that lends the phone's mobile data out of this checkout before the build. Run on a throwaway checkout: it changes files.
# Why (31 Dec 2026): the first store version ships without lending; Apple may read it as a proxy.
set -eu
cd "$(dirname "$0")/../modules/mobile-socket"
rm -rf ios expo-module.config.json
printf '%s\n' "// Not in this build (tools/store-strip.sh)." "export const openSocket = async () => { throw new Error('not in this build'); };" > index.js
