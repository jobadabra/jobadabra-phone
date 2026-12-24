import {requireNativeModule} from 'expo-modules-core';

/** The time (ms) iOS stops running this build, or null when it has no end. */
export const signedUntil = () => { try { return requireNativeModule('AppBuild').signedUntil(); } catch { return null; } };
