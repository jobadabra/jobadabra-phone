// Focus's top, as the computer has it: Up next under its two tabs, then Suggestions, three first.
import {useState} from 'react';
import {Pressable, View} from 'react-native';
import {Button, Card, Muted, Name, Pill, T, styles} from './parts';
import {Icon} from './icons';
import {useTheme} from './theme';
import {FIRST} from '../lib/board.mjs';

const TABS = [['yourMove', 'Your move'], ['waiting', 'Waiting on them']];

function Item({item, off, press}) {
  const c = useTheme(), mac = item.onMac;
  return (
    <Card tone={item.tone === 'neutral' ? undefined : item.tone} style={[styles.row, {alignItems: 'flex-start', paddingVertical: 12}]}>
      <View style={[styles.center, {width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2}]}><Icon name={item.icon} color={c.ink2} /></View>
      <View style={styles.grow}>
        <Name>{item.title}</Name>{item.lines.map((line, n) => <Muted key={`${n} ${line}`}>{line}</Muted>)}
        {item.pill || item.buttons.length ? <View style={styles.does}>{item.pill ? <Pill text={item.pill} tone={item.tone} dot /> : null}<View style={[styles.row, styles.right, {gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end'}]}>
          {item.buttons.map(button => <Button key={button.text} text={button.text} kind={button.does === 'done' ? 'plain' : 'key'} off={off && button.does === 'link'} onPress={() => press(item, button)} />)}
        </View></View> : null}
        {mac ? <Muted style={{marginTop: 6}}>Finish this on your computer</Muted> : null}
      </View>
    </Card>
  );
}

/** `board`: lib/board.mjs boardOf. `press(item, button)`. */
export function Board({board, off, press}) {
  const c = useTheme(), [tab, setTab] = useState('yourMove'), [all, setAll] = useState(false);
  const {items, total} = board.suggestions, shown = all ? items : items.slice(0, FIRST);
  return <>
    <T style={[styles.h2, {marginLeft: 4}]} accessibilityRole="header">Up next</T>
    <View style={{flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line}}>
      {TABS.map(([name, text]) => { const on = tab === name; return (
        <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected: on}} onPress={() => setTab(name)} style={{flexGrow: 1, alignItems: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, marginBottom: -1, borderBottomWidth: 3, borderBottomColor: on ? c.signalSolid : 'transparent'}}>
          <T style={{fontWeight: '600', color: on ? c.signal : c.muted, textAlign: 'center'}}>{`${text} (${board[name].total})`}</T>
        </Pressable>); })}
    </View>
    {board[tab].items.map(item => <Item key={item.id} item={item} off={off} press={press} />)}
    {tab === 'waiting' && !board.waiting.items.length ? <Muted style={{marginHorizontal: 4}}>No conversation is waiting on them.</Muted> : null}
    {shown.length ? <View style={[styles.row, {justifyContent: 'space-between', marginLeft: 4, marginTop: 4}]}><T style={[styles.h2, styles.shrink]} accessibilityRole="header">Suggestions</T><Muted>{`${shown.length} of ${total}`}</Muted></View> : null}
    {shown.map(item => <Item key={item.id} item={item} off={off} press={press} />)}
    {items.length > FIRST ? <Button text={all ? 'Show fewer' : `Show all ${items.length}`} kind="plain" onPress={() => setAll(!all)} /> : null}
  </>;
}
