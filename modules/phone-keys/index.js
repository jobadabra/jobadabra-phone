// This phone's keys and what it knows of its computer, in the iPhone's Keychain (ios/). A private key or the copy's key never comes to JavaScript.
import {requireNativeModule} from 'expo';

export const keys = requireNativeModule('PhoneKeys');
