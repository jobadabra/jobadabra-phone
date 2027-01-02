// The first screens of a phone that shows its computer's lists: connect, compare the number, the lists, disconnect, and the example. What is true is lib/connection.mjs's to say; this file only shows it.
import {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, ActivityIndicator, Animated, AppState, Image, Linking, Pressable, ScrollView, Share, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import * as Updates from 'expo-updates';
import app from '../app.json';
import {endLine, versionLine} from '../lib/build.mjs';
import {createConnection} from '../lib/connection.mjs';
import {ageLine, madeLine} from '../lib/copy.mjs';
import {SITE} from '../lib/site.mjs';
import {CodeScanner, mayScan} from '../modules/code-scanner';
import {keys} from '../modules/phone-keys';
import {signedUntil} from '../modules/app-build';
import Home, {Example} from './Home';
import {Icon} from './icons';
import {Button, Card, Muted, T, styles} from './parts';
import {useTheme} from './theme';

const tall = {minHeight: 50};
const Act = ({text, onPress, main}) => <Button text={text} onPress={onPress} kind={main ? 'solid' : 'plain'} style={tall} />;

/** One message in the middle of the screen: a mark, what is so, and what to press. `busy`: the mark is a spinner while the app waits. */
function Message({icon, title, text, note, busy, back, foot, children}) {
  const c = useTheme();
  return (
    <SafeAreaView style={{flex: 1, backgroundColor: c.bg}}>
      {back ? <Back onPress={back} /> : null}
      <ScrollView contentContainerStyle={{flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, paddingVertical: 24}}>
        {icon || busy ? <View style={[styles.tile, {backgroundColor: c.surface, borderColor: c.line, marginBottom: 18}]}>{busy ? <ActivityIndicator color={c.signalSolid} /> : <Icon name={icon} color={c.muted} size={27} />}</View>
          : <Image source={require('../assets/icon.png')} style={{width: 60, height: 60, borderRadius: 14, marginBottom: 18}} accessibilityIgnoresInvertColors />}
        <T accessibilityRole="header" style={[styles.h1, {textAlign: 'center'}]}>{title}</T>
        <Muted style={{fontSize: 17, lineHeight: 25, marginTop: 10, marginBottom: 24, textAlign: 'center'}}>{text}</Muted>
        <View style={{gap: 10, alignSelf: 'stretch'}}>{children}</View>
        {note ? <Muted style={{marginTop: 20, textAlign: 'center'}} accessibilityLiveRegion="polite">{note}</Muted> : null}
      </ScrollView>
      {foot}
    </SafeAreaView>
  );
}
/** Which version runs, and that a build of 7 days ends soon: the form's first screen says the same. */
function Build() {
  const ends = endLine(signedUntil());
  return <View style={{alignItems: 'center', paddingHorizontal: 28, paddingBottom: 10}}>{ends ? <Muted style={{textAlign: 'center', marginBottom: 4}}>{ends}</Muted> : null}<Muted style={{textAlign: 'center', fontSize: 13}}>{versionLine(app.expo.version, Updates)}</Muted></View>;
}
const LATE_MS = 5000;   // after this the opening screen says in words what it is doing
/**
 * The app's icon in the middle of the screen, its name and a small spinner under it. `still` (Reduce Motion is on): the words instead of a spinner.
 * While that is not known yet (null) neither is drawn, so that one never flickers into the other; after LATE_MS the words are there either way.
 * A screen reader always hears "Opening…".
 */
function Opening({still}) {
  const c = useTheme(), [late, setLate] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLate(true), LATE_MS); return () => clearTimeout(timer); }, []);
  return (
    <View style={{flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center'}} accessible accessibilityLabel="Jobadabra, Opening…">
      <Image source={require('../assets/icon.png')} style={{width: 88, height: 88, borderRadius: 20}} accessibilityIgnoresInvertColors />
      <View style={{position: 'absolute', top: '50%', left: 28, right: 28, marginTop: 60, alignItems: 'center', gap: 16}}>
        <T numberOfLines={1} adjustsFontSizeToFit style={[styles.h1, {textAlign: 'center'}]}>Jobadabra</T>
        {still === false ? <ActivityIndicator color={c.muted} /> : null}
        {still || late ? <Muted style={{fontSize: 17, textAlign: 'center'}}>Opening…</Muted> : null}
      </View>
    </View>
  );
}
/** The opening screen over the kept lists while they are checked: whole until the check ends, then it fades into them (with Reduce Motion it just goes). */
function Cover({up, still}) {
  const [left, setLeft] = useState(up), fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (up) { fade.setValue(1); setLeft(true); return undefined; }
    if (still !== false) { setLeft(false); return undefined; }
    const away = Animated.timing(fade, {toValue: 0, duration: 220, useNativeDriver: true});
    away.start(({finished}) => { if (finished) setLeft(false); });
    return () => away.stop();
  }, [up, still, fade]);
  if (!up && !left) return null;
  // `up` draws whole at once: the faded value of last time must not show the lists for a frame.
  return <Animated.View style={[StyleSheet.absoluteFill, {opacity: up ? 1 : fade}]} pointerEvents={up ? 'auto' : 'none'} accessibilityViewIsModal={up}><Opening still={still} /></Animated.View>;
}
function Back({onPress}) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={{flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 16, alignSelf: 'flex-start'}}>
      <Icon name="chevron" color={c.signal} style={{transform: [{rotate: '180deg'}]}} /><T style={[styles.strong, {color: c.signal}]}>Back</T>
    </Pressable>
  );
}
function Steps({back, scan}) {
  const c = useTheme();
  const step = (title, text) => <Card key={title}><T style={styles.h3}>{title}</T><Muted style={{fontSize: 15, lineHeight: 22, marginTop: 4}}>{text}</Muted></Card>;
  return (
    <View style={{flex: 1, backgroundColor: c.bg}}>
      <SafeAreaView edges={['top']} style={styles.grow}>
      <Back onPress={back} />
      <ScrollView contentContainerStyle={styles.list}>
        <T accessibilityRole="header" style={{fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4}}>Connect to your computer</T>
        {step('1. On your computer', 'Open Jobadabra, then Settings, Connections, Connect a phone. No code there? Update Jobadabra on your computer first.')}
        {step('2. On this phone', 'Press Scan the code and point this phone at your computer.')}
        {step('3. Press Allow on your computer', 'First check that both show the same number.')}
      </ScrollView>
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={{backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line}}><View style={{padding: 16, paddingBottom: 12}}><Act text="Scan the code" main onPress={scan} /></View></SafeAreaView>
    </View>
  );
}
/** The camera, dark in both themes: only the code matters here. */
function Scan({close, onCode}) {
  return (
    <View style={{flex: 1, backgroundColor: '#0b1016'}}>
      <StatusBar style="light" />
      <CodeScanner style={StyleSheet.absoluteFill} onCode={({nativeEvent}) => onCode(nativeEvent.text)} />
      <SafeAreaView style={{flex: 1, justifyContent: 'space-between'}}>
        <View style={{marginTop: 24, marginHorizontal: 20, padding: 14, borderRadius: 14, backgroundColor: 'rgba(11,16,22,0.8)'}}>
          <T accessibilityRole="header" style={[styles.h2, {color: '#e8ecf0', textAlign: 'center'}]}>Point at the code on your computer</T>
          <T style={{color: '#c3ccd6', textAlign: 'center', marginTop: 4}}>Settings, Connections, Connect a phone</T>
        </View>
        <View style={{alignSelf: 'center', width: 250, height: 250, borderRadius: 28, borderWidth: 3, borderColor: '#ffb224'}} />
        <Pressable accessibilityRole="button" onPress={close} style={[styles.button, tall, {marginHorizontal: 20, marginBottom: 12, borderColor: '#51657c', backgroundColor: 'rgba(11,16,22,0.8)'}]}><T style={[styles.buttonText, {color: '#e8ecf0'}]}>Cancel</T></Pressable>
      </SafeAreaView>
    </View>
  );
}
function ExamplePage({close, openForm}) {
  const c = useTheme();
  return (
    <View style={{flex: 1, backgroundColor: c.bg}}>
      <SafeAreaView edges={['top']}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 6, marginBottom: 4, paddingVertical: 8, paddingLeft: 12, paddingRight: 8, borderRadius: 12, backgroundColor: c.infoSoft}}>
          <Icon name="bang-circle" color={c.info} /><T style={[styles.grow, {fontSize: 14, lineHeight: 20, color: c.info}]}><T style={{fontSize: 14, lineHeight: 20, fontWeight: '700', color: c.info}}>This is an example.</T> The jobs are made up.</T>
          <Pressable accessibilityRole="button" onPress={close} style={[styles.button, {borderColor: c.info}]}><T style={[styles.buttonText, {color: c.info}]}>Close</T></Pressable>
        </View>
      </SafeAreaView>
      <Example openForm={openForm} under />
    </View>
  );
}

const WAY = 'On your computer, open Settings, Connections, Connect a phone, and scan the new code.';
/** `onLink`: told when the computer's code opened the app, so this comes to the front. `start`: only for drawing a screen by itself. */
export default function Connect({openForm, onLink, start}) {
  const [view, setView] = useState(start?.view || {screen: 'loading', number: '', offline: false, telling: false}), [page, setPage] = useState(start?.page || ''), link = useRef(null), told = useRef(onLink), wake = useRef(null);
  if (!link.current) link.current = createConnection({keys, onChange: setView});
  const at = link.current;
  const [still, setStill] = useState(null);   // Reduce Motion
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => setStill(false));
    const heard = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => heard.remove();
  }, []);
  useEffect(() => { told.current = onLink; }, [onLink]);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(on => at.reader(on)).catch(() => {});
    const heard = AccessibilityInfo.addEventListener('screenReaderChanged', on => at.reader(on));
    return () => heard.remove();
  }, [at]);
  // Runs once: the link the app was opened with stays the same for the app's whole life, and its code works once.
  useEffect(() => {
    const take = url => { if (at.take(url)) { setPage(''); told.current?.(); } };
    let timer, stopped = false, running = false;
    // Looks only while the app is in front, and once at each return.
    const look = async () => {
      if (running || stopped || AppState.currentState !== 'active') return;
      running = true; clearTimeout(timer);
      let wait = 2000;
      try { if (['loading', 'locked'].includes(at.view().screen)) await at.load(); wait = await at.tick(); } finally { running = false; }
      if (!stopped) timer = setTimeout(look, wait);
    };
    wake.current = look;
    at.load().then(() => Linking.getInitialURL()).then(take).catch(() => {}).then(look);
    const urls = Linking.addEventListener('url', ({url}) => { take(url); look(); }), app = AppState.addEventListener('change', state => { if (state === 'active') at.returned(); else if (state === 'background') at.left(); look(); });
    return () => { stopped = true; clearTimeout(timer); urls.remove(); app.remove(); };
  }, [at]);
  useEffect(() => { wake.current?.(); }, [view.screen]);   // a new state is looked at now, not when the slow clock comes round

  const connect = () => setPage('steps'), leave = () => { setPage(''); at.cancel(); };
  const untold = view.telling ? 'Our server does not know yet that this phone is disconnected. Jobadabra tells it as soon as there is a connection.' : '';
  if (page === 'example') return <ExamplePage close={() => setPage('')} openForm={openForm} />;
  const scan = () => mayScan().catch(() => false).then(may => setPage(may ? 'scan' : 'no-camera'));
  if (page === 'scan') return <Scan close={connect} onCode={text => { if (at.take(text)) setPage(''); }} />;
  if (page === 'no-camera') return (
    <Message icon="bang-circle" title="Jobadabra may not use the camera" text="Allow it in Settings. Or open the iPhone’s own Camera and point it at the code: that works too.">
      <Act text="Open Settings" main onPress={() => Linking.openSettings().catch(() => {})} /><Act text="Back" onPress={connect} /></Message>);
  if (page === 'steps') return <Steps back={leave} scan={scan} />;
  if (page === 'leave' && view.screen === 'connected') return (
    <Message icon="key" title="Disconnect this phone?" text="Your lists and their key are deleted from this phone now. To see them here again, connect it again.">
      <Act text="Disconnect" main onPress={() => { setPage(''); at.disconnect(); }} /><Act text="Keep it connected" onPress={() => setPage('')} /></Message>);
  // Owner, 1 January 2027, approved these words for an account whose data has moved to our database: its lists no longer come from the computer.
  const title = view.moved ? 'Connected' : 'Connected to your computer';
  if (page === 'phone' && view.screen === 'connected') return (
    <Message icon="tick" title={title} text={view.moved ? 'This iPhone shows your lists from our servers.' : 'This iPhone shows the lists from your computer.'} note={untold || (view.offline ? 'No connection. Trying again…' : '')} back={() => setPage('')} foot={<Build />}><Act text="Disconnect" onPress={() => setPage('leave')} /></Message>);
  const again = <Act text="How to connect" main onPress={connect} />, close = <Act text="Close" onPress={leave} />;
  const SCREENS = {
    loading: () => <Opening still={still} />,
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
    'no-net': () => <Message icon="globe" title="Can’t reach Jobadabra" text="Your internet or our server is not answering. Try again."><Act text="Try again" main onPress={() => at.ask()} />{close}</Message>,
    refused: () => <Message icon="globe" title="That did not work just now" text="Our server could not take the request. Try again in a few minutes."><Act text="Try again" main onPress={() => at.ask()} />{close}</Message>,
    stopped: () => <Message icon="key" title="This phone was disconnected" text="It was disconnected on your computer. Your lists are no longer on this phone.">{again}{close}</Message>,
    'not-yet': () => <Message icon="clock" title="Connecting isn’t ready yet" text="We’ll switch it on soon. Forms from our e-mail already open here.">{close}</Message>,
    // Nothing is said about the person's jobs before the first copy opened: no lists is not the same as empty lists.
    connected: () => (view.lists ? <Home lists={{...view.lists, kept: view.kept, unseen: view.unseen}} looked={() => at.looked()} state={view.offline ? 'offline' : 'list'} fresh={ageLine(view)} live={view.live} made={madeLine(view.made)} away={view.away} openForm={openForm} page={app => at.page(app)} onPhone={() => setPage('phone')} dismiss={id => at.press('dismiss', id)} done={(what, app, notes) => at.press(what, app, notes)} undoing={view.undoing} undo={view.undo} onUndo={() => at.undo()} apply={id => at.press('apply', id)} unask={id => at.cancelApply(id)} save={id => at.press(view.lists.saved.includes(id) ? 'unsave' : 'save', id)} />
      : <Message title={title} text={view.moved ? 'Your lists are on their way.' : 'Your lists are on their way. Keep Jobadabra open on your computer.'} busy note={untold || (view.offline ? 'No connection. Trying again…' : '')}><Act text="Disconnect" onPress={() => setPage('leave')} /></Message>),
  };
  // A moment's cover over the kept lists (lib/connection.mjs `checking`): the screens stay mounted, so the tab and the open job are not lost.
  return <View style={{flex: 1}}>{SCREENS[view.screen]()}<Cover up={view.screen === 'connected' && !!view.checking} still={still} /></View>;
}
function Number({text}) {
  const c = useTheme();
  return <View style={{backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 14, paddingVertical: 18, marginBottom: 10}}><T accessibilityLabel={text.replace(/\D/g, '').split('').join(' ')} maxFontSizeMultiplier={1.3} style={{fontSize: 44, lineHeight: 52, fontWeight: '700', letterSpacing: 2, textAlign: 'center', fontVariant: ['tabular-nums']}}>{text}</T></View>;
}
