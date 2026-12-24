// Jobadabra on the iPhone: the shell around the app's screens. A normal build holds one, the form (FormFlow.js).
// A build made with EXPO_PUBLIC_LISTS=1 also holds connecting to the person's computer (screens/Connect.js); off until our site's PHONE_COPY is on.
// A build made with EXPO_PUBLIC_EXAMPLE=1 instead holds Focus, Jobs and Applying (screens/Home.js) with made-up jobs, to try them on a phone.
// Invariant: the form stays mounted, so a link is always heard, and it is always in front while it is open: its connection never runs behind another screen.
import {useCallback, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import FormFlow from './FormFlow';
import {canLeave, formInFront} from './lib/front.mjs';
import Connect from './screens/Connect';
import {Example} from './screens/Home';
import {Icon} from './screens/icons';
import {useTheme} from './screens/theme';

const EXAMPLE = process.env.EXPO_PUBLIC_EXAMPLE === '1', LISTS = !EXAMPLE && process.env.EXPO_PUBLIC_LISTS === '1', MORE = EXAMPLE || LISTS;

export default function App() {
  const {dark} = useTheme(), [front, setFront] = useState(!MORE), [screen, setScreen] = useState('wait');
  const onScreen = useCallback(name => { if (MORE) { setScreen(name); setFront(was => formInFront(was, name)); } }, []);
  const onLink = useCallback(() => setFront(was => was && !canLeave(screen)), [screen]);   // an open form stays in front; the number waits behind it
  return (
    <SafeAreaProvider style={styles.fill}>
      <StatusBar style={front || dark ? 'light' : 'dark'} />
      <View style={front ? styles.fill : styles.away}>
        <FormFlow onScreen={onScreen} behind={!front} />
        {MORE && canLeave(screen) ? <SafeAreaView edges={['top']} style={styles.back}><Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={() => setFront(false)} style={styles.backButton}><Icon name="chevron" color="#ffb224" size={24} style={styles.flip} /></Pressable></SafeAreaView> : null}
      </View>
      {EXAMPLE ? <View style={front ? styles.away : styles.fill}><Example openForm={() => setFront(true)} /></View> : null}
      {LISTS ? <View style={front ? styles.away : styles.fill}><Connect openForm={() => setFront(true)} onLink={onLink} /></View> : null}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({fill: {flex: 1, backgroundColor: '#0b1016'}, away: {display: 'none'}, back: {position: 'absolute', top: 0, left: 8}, backButton: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center'}, flip: {transform: [{rotate: '180deg'}]}});
