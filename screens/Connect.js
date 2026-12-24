// The first screens of a phone that shows its computer's lists: connect, compare the number, connected, disconnect, and the example. What is true is lib/connection.mjs's to say; this file only shows it.
// Until the three screens read the real copy, a connected phone shows only that it is connected.
import {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, Image, Linking, Pressable, ScrollView, Share, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {createConnection} from '../lib/connection.mjs';
import {SITE} from '../lib/site.mjs';
import {keys} from '../modules/phone-keys';
import Home from './Home';
import {Icon} from './icons';
import {Button, Card, Muted, T, styles} from './parts';
import {useTheme} from './theme';

const tall = {minHeight: 50};
const Act = ({text, onPress, main}) => <Button text={text} onPress={onPress} kind={main ? 'solid' : 'plain'} style={tall} />;

/** One message in the middle of the screen: a mark, what is so, and what to press. `busy`: the mark is a spinner while the app waits. */
function Message({icon, title, text, note, busy, children}) {
  const c = useTheme();
  return (
    <SafeAreaView style={{flex: 1, backgroundColor: c.bg}}>
      <ScrollView contentContainerStyle={{flexGrow: 1, justifyContent: 'center', paddingHorizontal: 28, paddingVertical: 24}}>
        {icon || busy ? <View style={[styles.tile, {backgroundColor: c.surface, borderColor: c.line, marginBottom: 18}]}>{busy ? <ActivityIndicator color={c.signalSolid} /> : <Icon name={icon} color={c.muted} size={27} />}</View>
          : <Image source={require('../assets/icon.png')} style={{width: 60, height: 60, borderRadius: 14, marginBottom: 18}} accessibilityIgnoresInvertColors />}
        <T accessibilityRole="header" style={styles.h1}>{title}</T>
        <Muted style={{fontSize: 17, lineHeight: 25, marginTop: 10, marginBottom: 24}}>{text}</Muted>
        <View style={{gap: 10}}>{children}</View>
        {note ? <Muted style={{marginTop: 20}} accessibilityLiveRegion="polite">{note}</Muted> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
function Steps({back}) {
  const c = useTheme();
  const step = (title, text) => <Card key={title}><T style={styles.h3}>{title}</T><Muted style={{fontSize: 15, lineHeight: 22, marginTop: 4}}>{text}</Muted></Card>;
  return (
    <SafeAreaView style={{flex: 1, backgroundColor: c.bg}}>
      <Pressable accessibilityRole="button" onPress={back} hitSlop={8} style={{flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 16, alignSelf: 'flex-start'}}>
        <Icon name="chevron" color={c.signal} style={{transform: [{rotate: '180deg'}]}} /><T style={[styles.strong, {color: c.signal}]}>Back</T>
      </Pressable>
      <ScrollView contentContainerStyle={styles.list}>
        <T accessibilityRole="header" style={{fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4}}>Connect to your computer</T>
        {step('1. On your computer', 'Open Jobadabra, then Settings, Connections, Connect a phone.')}
        {step('2. On this phone', 'Open the Camera and point it at the code on your computer.')}
        {step('3. Press Allow on your computer', 'First check that both show the same number.')}
      </ScrollView>
    </SafeAreaView>
  );
}
function Example({close, openForm}) {
  const c = useTheme();
  return (
    <View style={{flex: 1, backgroundColor: c.bg}}>
      <SafeAreaView edges={['top']}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 6, marginBottom: 4, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: 12, backgroundColor: c.infoSoft}}>
          <Icon name="bang-circle" color={c.info} /><T style={[styles.grow, {fontSize: 14, lineHeight: 20, color: c.info}]}><T style={{fontSize: 14, lineHeight: 20, fontWeight: '700', color: c.info}}>This is an example.</T> The jobs are made up.</T>
          <Pressable accessibilityRole="button" onPress={close} style={[styles.button, {borderColor: c.info}]}><T style={[styles.buttonText, {color: c.info}]}>Close</T></Pressable>
        </View>
      </SafeAreaView>
      <Home openForm={openForm} under />
    </View>
  );
}

const WAY = 'On your computer, open Settings, Connections, Connect a phone, and scan the new code.';
/** `onLink`: told when the computer's code opened the app, so this comes to the front. `start`: only for drawing a screen by itself. */
export default function Connect({openForm, onLink, start}) {
  const [view, setView] = useState(start?.view || {screen: 'loading', number: '', offline: false, telling: false}), [page, setPage] = useState(start?.page || ''), link = useRef(null), told = useRef(onLink);
  if (!link.current) link.current = createConnection({keys, onChange: setView});
  const at = link.current;
  useEffect(() => { told.current = onLink; }, [onLink]);
  // Runs once: the link the app was opened with stays the same for the app's whole life, and its code works once.
  useEffect(() => {
    const take = url => { if (at.take(url)) { setPage(''); told.current?.(); } };
    let timer, stopped = false, running = false;
    // Looks only while the app is in front, and once at each return.
    const look = async () => {
      if (running || stopped || AppState.currentState !== 'active') return;
      running = true; clearTimeout(timer);
      if (['loading', 'locked'].includes(at.view().screen)) await at.load();
      const wait = await at.tick();
      running = false;
      if (!stopped) timer = setTimeout(look, wait);
    };
    at.load().then(() => Linking.getInitialURL()).then(take).catch(() => {}).then(look);
    const urls = Linking.addEventListener('url', ({url}) => { take(url); look(); }), app = AppState.addEventListener('change', look);
    return () => { stopped = true; clearTimeout(timer); urls.remove(); app.remove(); };
  }, [at]);

  const connect = () => setPage('steps'), leave = () => { setPage(''); at.cancel(); };
  const untold = view.telling ? 'Our server does not know yet that this phone is disconnected. Jobadabra tells it as soon as there is a connection.' : '';
  if (page === 'example') return <Example close={() => setPage('')} openForm={openForm} />;
  if (page === 'steps') return <Steps back={leave} />;
  if (page === 'leave' && view.screen === 'connected') return (
    <Message icon="key" title="Disconnect this phone?" text="Your lists and their key are deleted from this phone now. To see them here again, connect it again.">
      <Act text="Disconnect" main onPress={() => { setPage(''); at.disconnect(); }} /><Act text="Keep it connected" onPress={() => setPage('')} /></Message>);
  const again = <Act text="How to connect" main onPress={connect} />, close = <Act text="Close" onPress={leave} />;
  const SCREENS = {
    loading: () => <Message title="Jobadabra" text="Opening…" busy />,
    locked: () => <Message icon="key" title="Unlock this iPhone" text="Jobadabra can read its key only while the iPhone is unlocked." />,
    start: () => <Message title="Your job search, on this phone" text="Jobadabra runs on your computer. Connect it once, and this phone shows what needs you, your job matches and your applications." note={untold || 'Opening a form from our e-mail? Its link works without connecting.'}>
      <Act text="Connect to your computer" main onPress={connect} /><Act text="Get Jobadabra on your computer" onPress={() => Share.share({url: SITE}).catch(() => {})} /><Act text="See an example" onPress={() => setPage('example')} /></Message>,
    asking: () => <Message title="Connecting to your computer" text="Keep Jobadabra open on your computer. The same number will appear on both screens." busy note={view.offline ? 'No connection. Trying again…' : ''}><Act text="Cancel" onPress={() => at.cancel()} /></Message>,
    number: () => <Message icon="key" title="Is this number on your computer too?" text="If it is, press Allow there. If it is not, press Cancel here." note={view.offline ? 'No connection. Trying again…' : ''}><Number text={view.number} /><Act text="Cancel" onPress={() => at.cancel()} /></Message>,
    replace: () => <Message icon="key" title="Connect to another computer?" text="This phone is connected to a computer already. It stays connected until the new one allows this phone.">
      <Act text="Connect to the new one" main onPress={() => at.ask()} /><Act text="Keep the one I have" onPress={() => at.cancel()} /></Message>,
    'no-code': () => <Message icon="clock" title="This code no longer works" text={`Each code works once, for 10 minutes. ${WAY}`}>{again}{close}</Message>,
    ended: () => <Message icon="clock" title="Not connected" text={`The request was refused on your computer, or its 10 minutes are over. ${WAY}`}>{again}{close}</Message>,
    failed: () => <Message icon="key" title="Not connected" text={`The keys of this phone and your computer did not fit, so Jobadabra stopped. ${WAY}`}>{again}{close}</Message>,
    'no-net': () => <Message icon="globe" title="No connection" text="Check your internet, then try again."><Act text="Try again" main onPress={() => at.ask()} />{close}</Message>,
    refused: () => <Message icon="globe" title="That did not work just now" text="Our server could not take the request. Try again in a few minutes."><Act text="Try again" main onPress={() => at.ask()} />{close}</Message>,
    stopped: () => <Message icon="key" title="This phone was disconnected" text="It was disconnected on your computer. Your lists are no longer on this phone.">{again}{close}</Message>,
    connected: () => <Message icon="tick" title="Connected to your computer" text="This phone may open the locked copy of your lists." note={untold || (view.offline ? 'No connection. Trying again…' : '')}><Act text="Disconnect" onPress={() => setPage('leave')} /></Message>,
  };
  return SCREENS[view.screen]();
}
function Number({text}) {
  const c = useTheme();
  return <View style={{backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 14, paddingVertical: 18, marginBottom: 10}}><T accessibilityLabel={text.replace(/\D/g, '').split('').join(' ')} maxFontSizeMultiplier={1.3} style={{fontSize: 44, lineHeight: 52, fontWeight: '700', letterSpacing: 2, textAlign: 'center', fontVariant: ['tabular-nums']}}>{text}</T></View>;
}
