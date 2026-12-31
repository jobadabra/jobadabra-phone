// The form on the iPhone: opens the form our servers keep for the person, and lends that one browser this phone's mobile data while the form is on the screen.
// Design: the form's screens are the site's own phone page (jobadabra-web website/public/ready-form.js); this app only opens the link, connects the mobile data first, and shows that page.
// Invariants: the link is used only after mobile data answered or the person chose to go without it; nothing here sends an application; no address, answer or key is written down.
import {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {activateKeepAwakeAsync, deactivateKeepAwake} from 'expo-keep-awake';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import * as Updates from 'expo-updates';
import {WebView} from 'react-native-webview';
import app from './app.json';
import {signedUntil} from './modules/app-build';
import {openSocket} from './modules/mobile-socket';
import {startRelay} from './lib/relay.mjs';
import {endLine, versionLine} from './lib/build.mjs';
import {afterAsking, askBehind, begin} from './lib/front.mjs';
import {SITE, ask, secretOf} from './lib/site.mjs';

const PAGE = `${SITE}/ready-form`, HOST = SITE.replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
const PROBE = SITE.startsWith('https:') ? HOST : 'www.jobadabra.top';   // a test build's own server is not on the internet
const LEND = process.env.EXPO_PUBLIC_STORE !== '1';   // the store build lends no mobile data
const net = () => new WebSocket(`${SITE.replace(/^http/, 'ws')}/api/ready/phone/net`, null, {headers: {Origin: SITE}});
const hasEnded = async () => { const reply = await ask('form'); return reply.status === 410 || (reply.status === 200 && reply.form?.held === false); };
const hasMobileData = () => openSocket(PROBE, 443).then(socket => { socket.close(); return true; }, () => false);

function Button({text, onPress, line}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed}) => [styles.button, line && styles.line, pressed && styles.pressed]}><Text style={[styles.buttonText, line && styles.lineText]}>{text}</Text></Pressable>;
}
function Screen({mark, title, text, children}) {
  return (
    <SafeAreaView style={styles.screen}>
      {mark ? <View style={styles.mark}><Text style={styles.markText}>{mark}</Text></View> : <Image source={require('./assets/icon.png')} style={styles.logo} accessibilityIgnoresInvertColors />}
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      <Text style={styles.text}>{text}</Text>
      {children}
    </SafeAreaView>
  );
}
const born = Date.now(), log = step => console.log(`Jobadabra start: ${step}, ${((Date.now() - born) / 1000).toFixed(1)} s`);   // read over the cable when a start hangs: the step and the seconds, never an address or a key
const SLOW_MS = 5000;

/** Which version runs, and from two days before it that a 7-day build ends. */
function Build({onLayout}) {
  const ends = endLine(signedUntil());
  return <SafeAreaView edges={['bottom']} style={styles.build} onLayout={onLayout}>{ends ? <Text style={styles.ends}>{ends}</Text> : null}<Text style={styles.version}>{versionLine(app.expo.version, Updates)}</Text></SafeAreaView>;
}
const STRIP = {connecting: ['#ffb224', 'Connecting your mobile data…'], on: ['#3cc4b8', 'Using your mobile data'], lost: ['#ffb224', 'Mobile data lost, connecting again…'], limit: ['#ffb224', '200 MB used. To go on, close and open again'], ended: ['#93a1b0', 'No longer using your mobile data'], without: ['#93a1b0', 'Not using your mobile data']};

/** `onScreen(name)`: told each screen it goes to, so the shell knows when the form is in front. `behind`: other screens cover it now, so nothing may open or connect by itself. */
export default function FormFlow({onScreen, behind = false}) {
  const [screen, setScreen] = useState('home'), [data, setData] = useState({state: 'connecting', bytes: 0}), [pasted, setPasted] = useState(''), [closed, setClosed] = useState(false), [footer, setFooter] = useState(0), [slow, setSlow] = useState(false);
  const link = useRef(''), relay = useRef(null), turn = useRef(0), web = useRef(null), covered = useRef(behind);
  useEffect(() => { covered.current = behind; }, [behind]);
  const go = useCallback(name => { setScreen(name); onScreen?.(name); }, [onScreen]);
  const stop = useCallback(() => { relay.current?.stop(); relay.current = null; }, []);

  // -> the form with the phone's mobile data behind it. A kept form opened earlier has no link any more: its cookie opens it.
  // `turn`: a link that arrives while this waits starts over, and what was under way then changes nothing more.
  const show = useCallback(async asked => {
    const without = asked || !LEND, mine = ++turn.current, old = () => mine !== turn.current;
    go('wait');
    const reached = without || await hasMobileData();
    if (old()) return undefined;
    if (!reached) return go('no-data');
    if (link.current) {
      const reply = await ask('open', {link: link.current});
      if (old()) return undefined;
      if (reply.status !== 200) return go({0: 'offline', 410: 'ended'}[reply.status] || 'refused');
      link.current = '';
    }
    stop();
    if (without) setData({state: 'without', bytes: 0});
    else {
      relay.current = startRelay({connect: net, openSocket, onChange: setData, hasEnded});
      const connected = await relay.current.ready;
      if (old()) return undefined;
      if (!connected) { stop(); return go('no-relay'); }
    }
    return go('form');
  }, [go, stop]);

  const take = useCallback(url => { const secret = secretOf(url); if (secret) { turn.current++; stop(); link.current = secret; go('ready'); } return !!secret; }, [go, stop]);
  const resume = useCallback(async () => {
    const mine = ++turn.current;
    go('wait');
    const reply = await ask('form');
    if (mine !== turn.current) return undefined;
    const next = afterAsking(reply, covered.current);
    if (next === 'open') return show(false);
    if (next === 'waits' || next === 'home') setClosed(next === 'waits');   // waits: the start page, with "Open the form again"
    return go(next === 'waits' ? 'home' : next);
  }, [go, show]);

  // At the start: the first page is there at once and never waits for the network; the question about a kept form runs behind it.
  const look = useCallback(async () => {
    const mine = ++turn.current, next = await askBehind({ask: () => ask('form'), old: () => mine !== turn.current, covered: () => covered.current, log});
    if (next === 'open') return show(false);
    if (next === 'waits') setClosed(true);
    return undefined;
  }, [show]);

  useEffect(() => {
    log('first screen');
    onScreen?.('home');
    begin({first: () => Linking.getInitialURL(), take, resume: look, failed: () => go('home')});
    const urls = Linking.addEventListener('url', ({url}) => take(url)), app = AppState.addEventListener('change', state => { if (state === 'active') relay.current?.wake(); });
    return () => { turn.current++; urls.remove(); app.remove(); stop(); };   // the turn: a question still running behind the page ends too
  }, [take, look, stop, go, onScreen]);
  useEffect(() => { setSlow(false); if (screen !== 'wait') return undefined; const timer = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(timer); }, [screen]);
  const leave = () => { turn.current++; stop(); setClosed(!link.current); go(link.current ? 'ready' : 'home'); };
  useEffect(() => { if (screen === 'form') { activateKeepAwakeAsync().catch(() => {}); return () => { deactivateKeepAwake().catch(() => {}); }; } return undefined; }, [screen]);

  const paste = async () => setPasted(take(await Clipboard.getStringAsync()) ? '' : 'That is not a form link. Copy it from our e-mail, then try again.');
  const again = () => (link.current ? show(false) : resume());
  const [dot, words] = STRIP[data.state];
  const SCREENS = {
    wait: () => <SafeAreaView style={styles.screen}><ActivityIndicator color="#ffb224" size="large" /><Text style={[styles.text, styles.middle]}>Opening your form…</Text>{slow ? <><Button line text="Close" onPress={leave} /><Build /></> : null}</SafeAreaView>,
    home: () => <Screen title="Check your forms on this phone" text="When a form waits for you, we e-mail you a link. Open it on this phone and choose “Open in the Jobadabra app”.">
      {closed ? <Button text="Open the form again" onPress={resume} /> : null}<Button line text="Paste a link" onPress={paste} />{pasted ? <Text style={styles.note}>{pasted}</Text> : null}
      <View style={{height: footer}} /><Build onLayout={event => setFooter(Math.ceil(event.nativeEvent.layout.height))} /></Screen>,   // the spacer keeps the footer's measured room below the buttons: a long expiry line or large text never covers them
    ready: () => <Screen title="Your form is ready to check" text={LEND ? 'While it is open here, the employer’s site is reached through this phone’s mobile data. That counts towards your data plan. Nothing is sent until you press Send.' : 'Nothing is sent until you press Send.'}>
      <Button text="Open the form" onPress={() => show(false)} /></Screen>,
    'no-data': () => <Screen mark="!" title="Mobile data is not available" text="Turn it on in Settings, or move to where you have a signal. Wi-Fi can stay on.">
      <Button text="Try again" onPress={again} /><Button line text="Open without mobile data" onPress={() => show(true)} /><Text style={styles.note}>The site then sees our server’s address, and its robot check may refuse it.</Text></Screen>,
    'no-relay': () => <Screen mark="!" title="Your mobile data did not connect" text="Our server did not take the connection. Your answers are kept.">
      <Button text="Try again" onPress={again} /><Button line text="Open without mobile data" onPress={() => show(true)} /></Screen>,
    offline: () => <Screen mark="!" title="No connection" text="Check your internet, then try again."><Button text="Try again" onPress={again} /></Screen>,
    refused: () => <Screen mark="!" title="The form did not open" text="Our server could not open it just now. Nothing was sent. Try again in a few minutes."><Button text="Try again" onPress={again} /></Screen>,
    ended: () => <Screen mark="!" title="This link no longer works" text="It was opened somewhere else, or the form is no longer open. Open Jobadabra on your computer to finish this application."><Button line text="Close" onPress={() => { link.current = ''; go('home'); }} /></Screen>,
    form: () => (
      <View style={styles.fill}>
        <SafeAreaView edges={['top']} style={styles.strip}>
          <View style={[styles.dot, {backgroundColor: dot}]} />
          <Text style={styles.stripText} numberOfLines={1}>{words}{data.state === 'on' || data.state === 'lost' ? ` · ${data.bytes < 1e5 ? 'under 0.1' : (data.bytes / 1e6).toFixed(1)} MB` : ''}</Text>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { stop(); setClosed(true); go('home'); }}><Text style={styles.close}>Close</Text></Pressable>
        </SafeAreaView>
        <WebView ref={web} onContentProcessDidTerminate={() => web.current?.reload()} style={styles.web} source={{uri: PAGE}} sharedCookiesEnabled originWhitelist={[SITE]} onShouldStartLoadWithRequest={({url}) => url === PAGE || url.startsWith(`${PAGE}#`)}
          bounces={false} allowsLinkPreview={false} contentInsetAdjustmentBehavior="never" keyboardDisplayRequiresUserAction={false} />
      </View>
    ),
  };
  return SCREENS[screen]();
}

// The site's phone page's own colours and sizes (ready-form.css), so the two read as one.
const styles = StyleSheet.create({
  fill: {flex: 1, backgroundColor: '#0b1016'},
  screen: {flex: 1, backgroundColor: '#0b1016', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 40},
  logo: {width: 56, height: 56, borderRadius: 13},
  mark: {width: 56, height: 56, borderRadius: 28, backgroundColor: '#ffb224', alignItems: 'center', justifyContent: 'center'},
  markText: {fontSize: 28, fontWeight: '700', color: '#0b1016'},
  title: {color: '#e8ecf0', fontSize: 28, lineHeight: 33, fontWeight: '700', letterSpacing: -0.5, marginTop: 18, marginBottom: 10},
  text: {color: '#93a1b0', fontSize: 17, lineHeight: 25, marginBottom: 26},
  middle: {textAlign: 'center', marginTop: 18},
  button: {minHeight: 50, borderRadius: 25, backgroundColor: '#ffb224', alignItems: 'center', justifyContent: 'center', marginBottom: 12},
  buttonText: {color: '#14110c', fontSize: 17, fontWeight: '600'},
  line: {backgroundColor: 'transparent', borderWidth: 1, borderColor: '#2d3c4d'},
  lineText: {color: '#e8ecf0'},
  pressed: {opacity: 0.7},
  note: {color: '#93a1b0', fontSize: 14, lineHeight: 20, textAlign: 'center'},
  build: {position: 'absolute', left: 28, right: 28, bottom: 12, gap: 8},
  ends: {color: '#ffb224', fontSize: 14, lineHeight: 20, textAlign: 'center'},
  version: {color: '#93a1b0', fontSize: 13, lineHeight: 18, textAlign: 'center'},
  strip: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#1f2b38'},
  dot: {width: 8, height: 8, borderRadius: 4},
  stripText: {flex: 1, color: '#93a1b0', fontSize: 14, fontVariant: ['tabular-nums']},
  close: {color: '#e8ecf0', fontSize: 15, fontWeight: '600'},
  web: {flex: 1, backgroundColor: '#0b1016'},
});
