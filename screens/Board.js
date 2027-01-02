// Focus's top, as the computer has it: Up next under its two tabs, then Suggestions, three first.
import {useState} from 'react';
import {Pressable, View} from 'react-native';
import {Button, Card, Muted, Name, Pill, Source, T, styles} from './parts';
import {Icon} from './icons';
import {RowPresses} from './RowPresses';
import {useTheme} from './theme';
import {FIRST} from '../lib/board.mjs';

const TABS = [['yourMove', 'Your move', 'Nothing waits for you right now.'], ['waiting', 'Waiting on them', 'No conversation is waiting on them.']];
let picked = '';   // the tab last pressed, kept while the app runs, as the computer keeps it

function Item({item, off, press, done}) {
  const c = useTheme(), mac = item.onMac, own = !!done && !!(item.done || item.acts || item.ways?.length || item.posting);
  return (
    <Card tone={item.tone === 'neutral' ? undefined : item.tone} style={[styles.row, {alignItems: 'flex-start', paddingVertical: 12}]}>
      <View style={[styles.center, {width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2}]}><Icon name={item.icon} color={c.ink2} /></View>
      <View style={styles.grow}>
        <Name>{item.title}</Name>{item.lines.map((line, n) => <Muted key={`${n} ${line}`}>{line}</Muted>)}
        {item.pill || item.buttons.length || own ? <View style={styles.does}>{item.pill ? <Pill text={item.pill} tone={item.tone} dot /> : null}<View style={[styles.row, styles.right, {gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end'}]}>
          <RowPresses item={item} done={done} />
          {item.buttons.map((button, n) => <Button key={`${n} ${button.text}`} text={button.text} kind={button.does === 'done' ? 'plain' : 'key'} off={off && button.does === 'link'} onPress={() => press(item, button)} />)}
        </View></View> : null}
        {mac ? <Muted style={{marginTop: 6}}>{item.macWord ? `${item.macWord}: finish this on your computer` : 'Finish this on your computer'}</Muted> : null}
      </View>
    </Card>
  );
}

// Today's progress, as the top of the computer's Focus says it.
function Today({today, funnel}) {
  const c = useTheme(), part = Math.min(1, today.applied / Math.max(1, today.target));
  return (
    <Card style={{paddingVertical: 12, gap: 6}}>
      <Name>Today's progress</Name>
      <T><T style={{fontSize: 22, fontWeight: '700'}}>{today.applied}</T>{` / ${today.target} applications today`}</T>
      <View style={{height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.line}}><View style={{height: 6, width: `${Math.round(part * 100)}%`, backgroundColor: c.signal}} /></View>
      {funnel ? <Muted>{`Applied ${funnel.applied} · Replies ${funnel.replies}`}</Muted> : null}
    </Card>
  );
}

/** `board`: lib/board.mjs boardOf. `press(item, button)`; `done`: as RowPresses takes it. `made`: when the computer made it, where it is older than the lists around it. */
export function Board({board, made, off, press, done}) {
  const c = useTheme(), [chosen, setChosen] = useState(picked), [all, setAll] = useState(false);
  // With none pressed yet: Your move, unless it is empty and something waits on them.
  const tab = chosen || (!board.yourMove.items.length && board.waiting.items.length ? 'waiting' : 'yourMove'), setTab = name => { picked = name; setChosen(name); };
  const {items} = board.suggestions, shown = all ? items : items.slice(0, FIRST);
  return <>
    {made ? <Source title="From your computer" when={made} tone="warn" /> : null}
    {board.today ? <Today today={board.today} funnel={board.funnel} /> : null}
    <T style={[styles.h2, {marginLeft: 4}]} accessibilityRole="header">Up next</T>
    <View style={{flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line}}>
      {TABS.map(([name, text]) => { const on = tab === name; return (
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected: on}} onPress={() => setTab(name)} style={{flexGrow: 1, alignItems: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, marginBottom: -1, borderBottomWidth: 3, borderBottomColor: on ? c.signalSolid : 'transparent'}}>
          <T style={{fontWeight: '600', color: on ? c.signal : c.muted, textAlign: 'center'}}>{`${text} (${board[name].total})`}</T>
        </Pressable>); })}
    </View>
    {board[tab].items.map(item => <Item key={item.id} item={item} off={off} press={press} done={done} />)}
    {!board[tab].items.length ? <Muted style={{marginHorizontal: 4}}>{TABS.find(([name]) => name === tab)[2]}</Muted> : null}
    {shown.length ? <View style={[styles.row, {justifyContent: 'space-between', marginLeft: 4, marginTop: 4}]}><T style={[styles.h2, styles.shrink]} accessibilityRole="header">Suggestions</T><Muted>{`${shown.length} of ${items.length}`}</Muted></View> : null}
    {shown.map(item => <Item key={item.id} item={item} off={off} press={press} done={done} />)}
    {items.length > FIRST ? <Button text={all ? 'Show fewer' : `Show all ${items.length}`} kind="plain" onPress={() => setAll(!all)} /> : null}
  </>;
}
