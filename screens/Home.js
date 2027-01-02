// The three screens and their bottom bar. Home draws what it is given: the person's own lists (screens/Connect.js), or the example's made-up ones (Example, below).
import {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, Keyboard, Linking, Pressable, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {DONE} from '../lib/copy.mjs';
import {JOBS, LIVE, NEXT, SAVED, STEPS} from '../lib/example.mjs';
import {countOf, shown, strong, toggled, focusOf} from '../lib/lists.mjs';
import {Applying, Badge} from './Applying';
import {Focus} from './Focus';
import {Icon} from './icons';
import {Job, Jobs} from './Jobs';
import {Button, T, styles} from './parts';
import {useTheme} from './theme';

const TABS = [['Focus', 'target'], ['Jobs', 'briefcase'], ['Applying', 'send']];
const NO_STEPS = {filling: [], needs: [], ready: [], sent: []};
const NOTHING = {next: [], jobs: [], steps: NO_STEPS, saved: [], dismissed: []};

/** Said for a few seconds after a Dismiss, over the foot of the list, with the way back. */
function Undo({said, onPress}) {
  const c = useTheme();
  useEffect(() => { AccessibilityInfo.announceForAccessibility(said); }, []);
  return (
    <View style={{position: 'absolute', left: 16, right: 16, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, paddingRight: 8, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
      <T style={styles.grow}>{said}</T>
      <Button text="Undo" onPress={onPress} style={{minHeight: 44}} />
    </View>
  );
}

// A job stored under its e-mail (a recruiter's lead) has no page to open: the button must never lead to a mailbox.
const postingOf = ({link}, web) => (link && !/^https:\/\/mail\.google\.com\//.test(link) ? () => web(link) : null);

const SAID = {withdraw: 'Withdrawn.', details_skipped: 'Skipped.'};   // what the Undo bar says; the rest are a Dismiss
/**
 * `lists`: {next, jobs, steps, saved, dismissed, kept?} (lib/copy.mjs drawn). `state`: list, loading or offline. `fresh`: the line under a screen's title. `save(id)`, `dismiss(id)`: the person's own presses. `undo`: the Dismiss that can still be taken back, with `onUndo()`.
 * `page(app)`: one application's job, or null (lib/connection.mjs).
 * `live`, `made`, `away`: what Always on found beside the computer's lists (lib/copy.mjs). `under`: something above it already keeps clear of the top of the screen. `onSub`, `onPhone`: see Head in parts.js.
 */
export default function Home({lists = NOTHING, live, made, away, state, fresh, save, dismiss, apply, unask, openForm, page, onSub, onPhone, under = false, undo, onUndo, looked, done, undoing, start = {}}) {
  const c = useTheme();
  const [tab, setTab] = useState(start.tab || 'Focus'), [step, setStep] = useState(start.step || 'needs'), [open, setOpen] = useState(start.job || null), [only, setOnly] = useState(false), [query, setQuery] = useState('');
  const {board, boardMade, next, suggestions = [], jobs, steps, saved, dismissed, kept = {}, unseen = []} = lists, waiting = countOf(steps.needs), left = id => { dismiss(id); setOpen(null); };
  const web = link => Linking.openURL(link).catch(() => {});
  // The list with the search field stays mounted under the job, so its keyboard would stay over the job too.
  const asked = useRef(0);   // an application's page that is slow to come opens only if nothing else was opened meanwhile
  const openJob = job => { Keyboard.dismiss(); setOpen(job); };
  useEffect(() => { asked.current++; }, [open, tab]);
  const mine = focusOf(steps, next), openStep = name => { setStep(name); setTab('Applying'); };
  const openRow = row => openJob({...(jobs.find(job => job.id === row.job) || {...row, job: undefined, fits: [], check: []}), note: row.note});
  const common = {state, fresh, onSub, onPhone, openForm, openJob};
  const does = item => (item.does === 'form' ? openForm() : item.does === 'job' ? openJob(item.job) : web(item.does));
  // A board button: a job this phone lists, or an application our server can show, opens here; any other address in the browser; Done is the person's own press.
  const press = (item, button) => {
    if (button.does === 'done') return done?.(button.what, item.app);
    const job = button.does === 'job' && jobs.find(one => one.link === button.link);
    if (job) return openJob(job);
    if (button.does !== 'job' || !item.app || !page) return web(button.link);
    const mine = ++asked.current, still = then => found => mine === asked.current && then(found);
    return page(item.app).then(still(found => (found ? openJob(found) : web(button.link))), still(() => web(button.link)));
  };
  const screens = {
    Focus: () => <Focus {...common} board={board} boardMade={boardMade} press={press} done={done} next={next} suggestions={suggestions} needs={mine.needs} ready={mine.ready} openRow={openRow} openStep={openStep} matches={strong(jobs.filter(job => !mine.taken.has(job.id)), {saved, dismissed})} does={does} live={live} made={made} away={away} />,
    Jobs: () => <Jobs {...common} fresh={state === 'loading' ? 'Loading your jobs…' : fresh} jobs={shown(jobs, {saved, dismissed, only})} {...{saved, kept, only, setOnly, query, setQuery, save}} unseen={unseen} looked={looked} dismiss={left} live={live} made={made} openLink={web} />,
    Applying: () => <Applying {...common} away={away} {...{steps, step, setStep}} openJob={openRow} />,
  };
  return (
    <View style={{flex: 1, backgroundColor: c.bg}}>
      <SafeAreaView edges={under ? [] : ['top']} style={styles.grow}>
        {/* The list stays mounted under an opened job, so Back returns to the same place in it. */}
        <View style={[styles.grow, open && {display: 'none'}]}>{screens[tab]()}</View>
        {open ? <Job job={jobs.find(job => job.id === open.id) || open} note={open.note} apply={apply} unask={unask} from={tab} back={() => setOpen(null)} saved={saved.includes(open.id)} kept={kept[open.id]} save={save} dismiss={left} decide={jobs.some(job => job.id === open.id)} openPosting={postingOf(jobs.find(job => job.id === open.id) || open, web)} /> : null}
        {undo && !open ? <Undo key={undo} said={DONE.includes(undoing) ? 'Done.' : SAID[undoing] || 'Dismissed.'} onPress={onUndo} /> : null}
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={{backgroundColor: c.surface, borderTopWidth: open ? 0 : 1, borderTopColor: c.line}}>
        {open ? null : <View style={{flexDirection: 'row', paddingHorizontal: 16}}>
          {TABS.map(([name, icon]) => (
            <Pressable key={name} accessibilityRole="tab" accessibilityState={{selected: tab === name}} accessibilityLabel={name === 'Applying' && waiting ? `${name}, ${waiting}` : name} onPress={() => setTab(name)} style={{flex: 1, alignItems: 'center', gap: 3, paddingTop: 9, paddingBottom: 4}}>
              <View><Icon name={icon} size={25} color={tab === name ? c.signal : c.muted} />{name === 'Applying' && waiting ? <View style={{position: 'absolute', left: 18, top: -5}}><Badge n={waiting} loud /></View> : null}</View>
              <T maxFontSizeMultiplier={1.2} style={{fontSize: 12, lineHeight: 16, fontWeight: '600', color: tab === name ? c.signal : c.muted}}>{name}</T>
            </Pressable>))}
        </View>}
      </SafeAreaView>
    </View>
  );
}

// The example's states: a press on the line under a screen's title goes to the next one. What is saved or dismissed stays in memory.
const STATES = ['list', 'empty', 'loading', 'offline'];
const FRESH = {list: 'Updated just now', empty: 'Updated just now', loading: 'Loading…', offline: 'Updated today 07:40'};
export function Example({start = {}, ...more}) {
  const [state, setState] = useState(start.state || 'list'), [saved, setSaved] = useState(SAVED), [dismissed, setDismissed] = useState([]);
  const none = state === 'empty' || state === 'loading';
  const beside = state === 'list' ? LIVE : {};
  return <Home {...more} {...beside} start={start} state={state} fresh={FRESH[state]} onSub={() => setState(STATES[(STATES.indexOf(state) + 1) % STATES.length])} save={id => setSaved(list => toggled(list, id))} dismiss={id => setDismissed(list => [...list, id])}
    lists={{next: none ? [] : NEXT, jobs: none ? [] : JOBS, steps: none ? NO_STEPS : STEPS, saved, dismissed}} />;
}
