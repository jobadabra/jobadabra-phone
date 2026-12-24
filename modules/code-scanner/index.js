// The camera that reads the computer's code inside the app (ios/). Only Jobadabra's own code is ever told to the app; no picture is kept.
import {requireNativeModule, requireNativeView} from 'expo';

/** Asks iOS for the camera, the first time with its own question -> may it be used? */
export const mayScan = () => requireNativeModule('CodeScanner').allow();
export const CodeScanner = requireNativeView('CodeScanner');
