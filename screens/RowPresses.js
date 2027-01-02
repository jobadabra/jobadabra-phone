// The presses a Focus step has besides its own button, on a row of Up next and on a row of the board: ⋯, Done and what the Mac asks first.
import {ActionSheetIOS, Alert, Linking} from 'react-native';
import {Button} from './parts';

/** What a row's own button asks before its press: the Mac's questions. Each ends in a press or in nothing. */
function actOn(item, act, done) {
  const say = notes => done(act.press, item.app, notes);
  if (act.does === 'held') return Alert.prompt('How did it go?', 'What did you learn? Salary, next steps, people, questions asked', [{text: 'Cancel', style: 'cancel'}, {text: 'Save', onPress: notes => say(String(notes || '').trim())}], 'plain-text');
  if (act.does === 'notheld') return Alert.alert('The interview didn’t happen', 'Cancelled: logged on the job; its stage stays.\n\nMoved to a new date? Change it on your computer.', [{text: 'Close', style: 'cancel'}, {text: 'Cancelled', style: 'destructive', onPress: () => say()}]);
  if (act.does === 'feedback') {
    const entries = [...(item.mail ? [{label: 'Open email', run: () => Linking.openURL(item.mail).catch(() => {})}] : []), {label: 'I sent the request', run: () => say()}];
    return ActionSheetIOS.showActionSheetWithOptions({title: 'Ask for feedback', options: [...entries.map(one => one.label), 'Close'], cancelButtonIndex: entries.length}, at => entries[at]?.run());
  }
  return say();
}

/** The Mac's ⋯ menu of a row: the posting, then its way out. An entry that asks first is pressed only on its yes. */
function menuOf(item, done) {
  const pick = way => (way.ask ? Alert.alert(way.label, way.ask, [{text: 'Cancel', style: 'cancel'}, {text: 'Dismiss', style: 'destructive', onPress: () => done(way.press, item.app)}]) : done(way.press, item.app));
  const entries = [...(item.posting ? [{label: 'Open posting', run: () => Linking.openURL(item.posting).catch(() => {})}] : []), ...(item.ways || []).map(way => ({label: way.label, run: () => pick(way)}))];
  ActionSheetIOS.showActionSheetWithOptions({options: [...entries.map(one => one.label), 'Cancel'], cancelButtonIndex: entries.length}, at => entries[at]?.run());
}

/** `item`: a step with `ways`, `posting`, `done`, `acts` where it has them (lib/copy.mjs). `done(what, app, notes)`: the person's own press; without it nothing is offered. */
export function RowPresses({item, done}) {
  if (!done) return null;
  return <>
    {item.ways?.length || item.posting ? <Button text="⋯" label={`More for ${item.title}`} kind="plain" onPress={() => menuOf(item, done)} /> : null}
    {item.done ? <Button text="Done" kind="plain" onPress={() => done(item.done, item.app)} /> : null}
    {(item.acts || []).map(act => <Button key={act.text} text={act.text} kind="plain" onPress={() => actOn(item, act, done)} />)}
  </>;
}
