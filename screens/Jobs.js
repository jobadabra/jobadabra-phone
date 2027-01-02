// Jobs: the best matches, and one of them opened. Save and Dismiss are the person's own; Apply asks their computer to fill the form, and nothing here sends it.
import {useEffect, useRef, useState} from 'react';
import {PanResponder, Pressable, ScrollView, TextInput, View, useWindowDimensions} from 'react-native';
import {GROWS, Button, Card, Empty, Head, Loading, Muted, Name, Offline, Pill, Ring, Source, T, styles} from './parts';
import {Icon} from './icons';
import {useTheme} from './theme';
import {NOT_SENT, WAITING} from '../lib/copy.mjs';
import {fromEdge, goesBack} from '../lib/swipe.mjs';
import {found, modeSaid, placeLine} from '../lib/lists.mjs';
import {blocksOf} from '../lib/posting.mjs';

// The computer left the job as it was: something is prepared or started there.
const KEPT = {unsave: 'Still saved: you have started this application on your computer.', dismiss: 'Not dismissed: you have started this application on your computer.'};
const MODE = {Remote: 'good', Hybrid: 'info'};
// `label`: what VoiceOver reads where the text is the short form. `lines`: 1 on a card; on the opened job it wraps, its icon beside the first line.
const Fact = ({icon, text, label, lines}) => { const c = useTheme(); return <View style={[styles.row, {alignItems: 'flex-start', gap: 5, flexShrink: 1, maxWidth: '100%'}]}><Icon name={icon} color={c.muted} size={16} style={{marginTop: 2}} /><T numberOfLines={lines} accessibilityLabel={label} style={{fontSize: 14, lineHeight: 20, color: c.ink2, flexShrink: 1}}>{text}</T></View>; };
/** A card's place and work mode, on one line. The mode is not said twice where the place already starts with it. `large`: at large text the buttons go under it, as beside them it would be cut inside a word. */
const Where = ({job, large}) => { const short = placeLine(job.place); return <View style={[styles.row, !large && styles.grow, {gap: 8}, large && {flexWrap: 'wrap'}]}>
  {job.place ? <Fact icon="pin" text={short} label={job.place} lines={large ? undefined : 1} /> : null}{job.mode && !modeSaid(short, job.mode) ? <Pill text={job.mode} tone={MODE[job.mode]} /> : null}</View>; };

function Tabs({only, setOnly}) {
  const c = useTheme();
  return (
    <View style={{flexDirection: 'row', backgroundColor: c.seg, borderRadius: 12, padding: 3}}>
      {[[false, 'New matches'], [true, 'Saved']].map(([is, text]) => (
        <Pressable key={text} accessibilityRole="tab" accessibilityState={{selected: only === is}} onPress={() => setOnly(is)} style={[styles.grow, styles.center, {minHeight: 40, borderRadius: 9, backgroundColor: only === is ? c.segOn : 'transparent'}]}>
          <T style={{fontWeight: '600', color: only === is ? c.ink : c.muted}}>{text}</T>
        </Pressable>))}
    </View>
  );
}

/** Narrows the list as it is typed. The cross that empties it is the iPhone's own. */
function Search({query, setQuery}) {
  const c = useTheme();
  return <TextInput maxFontSizeMultiplier={GROWS} value={query} onChangeText={setQuery} placeholder="Search title, company or place" accessibilityLabel="Search title, company or place" placeholderTextColor={c.muted} autoCorrect={false} returnKeyType="search" clearButtonMode="always"
    style={{borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 12, paddingHorizontal: 14, minHeight: 44, fontSize: 16, color: c.ink}} />;
}

/** A job Always on found while the computer has not seen it: to read, not yet to save or dismiss. */
function LiveCard({job, open, fresh}) {
  const large = useWindowDimensions().fontScale > 1.3;
  return (
    <Card style={{paddingBottom: 10}}>
      <View style={styles.row}>{job.fit == null ? null : <Ring fit={job.fit} />}<View style={styles.grow}><Name>{job.title}</Name><Muted>{job.company}</Muted></View>{fresh ? <Pill text="New" tone="info" /> : null}</View>
      <View style={[{gap: 8, marginTop: 8}, !large && styles.row]}>
        <Where job={job} large={large} />
        {job.link ? <Button text="Open posting" onPress={() => open(job.link)} /> : null}
      </View>
    </Card>
  );
}

export function Jobs({live, made, openLink, state, fresh, jobs, saved, kept = {}, only, setOnly, query, setQuery, save, dismiss, openJob, onSub, onPhone, unseen = [], looked}) {
  const large = useWindowDimensions().fontScale > 1.3;
  const c = useTheme(), tabs = <Tabs only={only} setOnly={setOnly} />;
  const above = <View style={{paddingHorizontal: 16, paddingBottom: 12}}>{tabs}</View>;
  const beside = only ? [] : live?.jobs || [];
  const live_ = found(beside, query), list = found(jobs, query);
  // Looked at again only when the jobs themselves change: a mark stays for the visit.
  const there = [...jobs, ...live?.jobs || []].map(job => job.id).join(' ');
  useEffect(() => { looked?.(); }, [there]);
  return (
    <View style={styles.grow}>
      <Head title="Job matches" sub={fresh} busy={state === 'loading'} onSub={onSub} onPhone={onPhone} />
      {state === 'loading' ? <>{above}<Loading height={150} /></> : !jobs.length && !beside.length && state !== 'offline' ? <>{above}<Empty icon={only ? 'bookmark' : 'briefcase'} title={only ? 'No saved jobs yet.' : 'No new matches yet.'} /></> : (
        <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {state === 'offline' ? <Offline /> : null}{tabs}
          {jobs.length || beside.length ? <Search query={query} setQuery={setQuery} /> : null}
          {query.trim() && !list.length && !live_.length && (jobs.length || beside.length) ? <Muted style={{textAlign: 'center', marginTop: 24}}>No job matches that.</Muted> : null}
          {live_.length ? <Source title="New from Always on" when={live.pill} tone={live.fresh ? 'good' : undefined} /> : null}
          {live_.map(job => <LiveCard key={job.id} job={job} open={openLink} fresh={unseen.includes(job.id)} />)}
          {live_.length && list.length ? <Source title="From your computer" when={made} tone="warn" /> : null}
          {/* The whole card opens the job. Save and Dismiss are on the opened job (owner, 2 January 2027); VoiceOver has them here too, as the card's actions. */}
          {list.map(job => (
            <Pressable key={job.id} accessibilityRole="button" onPress={() => openJob(job)} style={({pressed}) => pressed && styles.dim}
              accessibilityActions={[{name: 'save', label: saved.includes(job.id) ? 'Saved' : 'Save'}, {name: 'dismiss', label: 'Dismiss'}]}
              onAccessibilityAction={({nativeEvent}) => (nativeEvent.actionName === 'save' ? save(job.id) : nativeEvent.actionName === 'dismiss' ? dismiss(job.id) : openJob(job))}>
              <Card>
                <View style={styles.row}>{job.fit == null ? null : <Ring fit={job.fit} />}<View style={styles.grow}><Name>{job.title}</Name><Muted>{job.company}</Muted></View>{unseen.includes(job.id) ? <Pill text="New" tone="info" /> : null}</View>
                {kept[job.id] ? <Muted style={{marginTop: 8}}>{KEPT[kept[job.id]]}</Muted> : null}
                {job.waiting ? <Muted style={{marginTop: 8}}>{job.unsent ? NOT_SENT : WAITING}</Muted> : null}
                {job.why ? <T style={{fontSize: 14, lineHeight: 20, color: c.ink2, marginTop: 10}}>{job.why}</T> : null}
                <View style={[styles.row, {gap: 8, marginTop: 10}]}>
                  <View style={[styles.grow, {gap: 8, alignItems: large ? 'flex-start' : 'center'}, !large && styles.row]}>
                    <Where job={job} large={large} />
                  </View>
                  <Icon name="chevron" color={c.muted} size={18} />
                </View>
              </Card>
            </Pressable>))}
        </ScrollView>
      )}
    </View>
  );
}

/** The posting's headings, lists and bold, as words only (lib/posting.mjs). */
const Posting = ({text}) => { const c = useTheme(); return <View style={{gap: 8, marginTop: 6}}>{blocksOf(text).map((block, n) => {
  const ink = {lineHeight: 22, color: block.kind === 'head' ? c.ink : c.ink2};   // a span sets its own colour, so it is given again
  const words = <T accessibilityRole={block.kind === 'head' ? 'header' : undefined} style={[ink, block.kind === 'head' && styles.strong, block.kind === 'item' && styles.grow]}>{block.spans.map((span, i) => <T key={i} style={[ink, span.bold && styles.strong]}>{span.text}</T>)}</T>;
  return block.kind === 'item' ? <View key={n} style={[styles.row, {alignItems: 'flex-start', gap: 9}]}><T style={{lineHeight: 22, color: c.muted}}>{block.mark}</T>{words}</View> : <View key={n}>{words}</View>;
})}</View>; };

const List = ({title, icon, tone, lines}) => { const c = useTheme(); return lines.length ? (
  <Card><T style={styles.h3} accessibilityRole="header">{title}</T><View style={{gap: 8, marginTop: 8}}>{lines.map((line, n) => <View key={`${n} ${line}`} style={[styles.row, {alignItems: 'flex-start', gap: 9}]}><Icon name={icon} color={c[tone]} size={18} style={{marginTop: 1}} /><T style={styles.grow}>{line}</T></View>)}</View></Card>) : null; };

/** One job. `decide`: false for a job already applied to, whose Save and Dismiss would mean nothing. */
export function Job({job, from, back, saved, kept, save, dismiss, apply, unask, openPosting, decide, note}) {
  const c = useTheme(), [asking, setAsking] = useState(false);
  const asks = !!(decide && apply && job.canApply), above = !!(job.waiting || job.refused || asks);
  // Not applied, and the phone cannot ask the computer: "Apply" opens the employer's page and says nothing of Jobadabra applying. `state`: lib/copy.mjs.
  const opens = !!openPosting && !asks && !job.state && !job.waiting && !job.refused;
  // A swipe from the left edge goes back, as everywhere on an iPhone. It is taken before the scroll view, and only when it is clearly sideways.
  const out = useRef(back);
  out.current = back;
  const swipe = useRef(PanResponder.create({onMoveShouldSetPanResponderCapture: (_, move) => fromEdge(move), onPanResponderTerminationRequest: () => false, onPanResponderRelease: (_, move) => { if (goesBack(move)) out.current(); }})).current;
  return (
    <View style={styles.grow} onAccessibilityEscape={back} {...swipe.panHandlers}>
      <Pressable accessibilityRole="button" onPress={back} hitSlop={8} style={[styles.row, {gap: 2, alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 14}]}><Icon name="chevron" color={c.signal} style={{transform: [{rotate: '180deg'}]}} /><T style={{fontSize: 16, fontWeight: '600', color: c.signal}}>{from}</T></Pressable>
      <ScrollView style={styles.grow} contentContainerStyle={styles.list}>
        <View style={styles.row}>{job.fit ? <Ring fit={job.fit} size={64} /> : null}<View style={styles.grow}><T style={{fontSize: 23, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4}} accessibilityRole="header">{job.title}</T><Muted style={{fontSize: 16, lineHeight: 22}}>{job.company}</Muted></View></View>{kept ? <Muted>{KEPT[kept]}</Muted> : null}
        <View style={[styles.row, {flexWrap: 'wrap'}]}>{job.place ? <Fact icon="pin" text={job.place} /> : null}{job.stage ? <Pill text={job.stage} /> : null}{job.mode ? <Pill text={job.mode} tone={MODE[job.mode]} /> : null}{job.posted ? <Fact icon="clock" text={`Posted ${job.posted}`} /> : null}</View>
        {note ? <Card tone="warn"><T style={styles.strong}>{note[0]}</T><Muted>{note[1]}</Muted></Card> : null}
        {job.facts?.length ? <Card style={{gap: 8}}>{job.facts.map(([label, value]) => <View key={label} style={[styles.row, {alignItems: 'flex-start'}]}><Muted style={{width: 108}}>{label}</Muted><T style={styles.grow}>{value}</T></View>)}</Card> : null}
        {job.why ? <Card><T style={{lineHeight: 22, color: c.ink2}}>{job.why}</T></Card> : null}
        {job.does?.length ? <Card><T style={styles.h3} accessibilityRole="header">What the role involves</T><View style={{gap: 6, marginTop: 8}}>{job.does.map((line, n) => <T key={`${n} ${line}`} style={{color: c.ink2}}>{line}</T>)}</View></Card> : null}
        <List title="Why it fits" icon="tick" tone="good" lines={job.fits} /><List title="What to check" icon="bang-circle" tone="warn" lines={job.check} />
        {job.about ? <Card><T style={styles.h3} accessibilityRole="header">About the job</T><Posting text={job.about} /></Card>
          // Why (a real iPhone, 1 January 2027): some copies hold no posting text (13 of 119 jobs) and the page ended after the reason, as if broken.
          : openPosting ? <Card><T style={styles.h3} accessibilityRole="header">About the job</T><T style={{color: c.ink2, lineHeight: 22, marginTop: 8}}>We don’t have this job’s description. Open the posting to read it.</T></Card> : null}
      </ScrollView>
      {above ? <View style={{gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.line}}>
        {job.refused ? <Muted style={{textAlign: 'center'}}>{job.refused}</Muted> : null}
        {job.waiting ? <View style={[styles.row, styles.center, {gap: 8, minHeight: 44}]}><Icon name="clock" color={c.muted} size={18} /><Muted style={{flexShrink: 1}}>{job.unsent ? NOT_SENT : WAITING}</Muted></View>
          : !asks ? null : asking ? <><T style={{textAlign: 'center'}}>Jobadabra on your computer fills this form. You send it.</T><View style={{flexDirection: 'row', gap: 10}}><Button text="Cancel" kind="plain" style={styles.grow} onPress={() => setAsking(false)} /><Button text="Apply" kind="solid" style={styles.grow} onPress={() => { setAsking(false); apply(job.id); }} /></View></>
            : <Button text="Apply" kind="solid" onPress={() => setAsking(true)} />}
        {job.waiting && job.cancel && unask ? <Button text="Cancel" kind="plain" onPress={() => unask(job.id)} /> : null}
      </View> : null}
      {/* One filled button (owner, 2 January 2027): Apply for a job not applied to, "Open job page" once it was. Dismiss and Save are the smaller pair under it. */}
      {!decide && !openPosting ? null : <View style={{gap: 10, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: c.surface, borderTopWidth: above ? 0 : 1, borderTopColor: c.line}}>
        {opens ? <Button text="Apply" kind="solid" onPress={openPosting} /> : openPosting ? <Button text="Open job page" kind={job.state === 'applied' ? 'solid' : 'plain'} onPress={openPosting} /> : null}
        {decide ? <View style={{flexDirection: 'row', gap: 10}}><Button text="Dismiss" kind="plain" style={styles.grow} onPress={() => dismiss(job.id)} /><Button text={saved ? 'Saved' : 'Save'} kind={saved ? 'key' : 'plain'} style={styles.grow} onPress={() => save(job.id)} /></View> : null}
      </View>}
    </View>
  );
}
