// Applying: the desktop's four steps. Nothing here sends: "Open filled form" opens the form page, where Send is the person's own press.
import {Pressable, ScrollView, View} from 'react-native';
import {countOf} from '../lib/lists.mjs';
import {Away, Button, Card, Count, Empty, Head, Loading, Logo, Muted, Name, Offline, T, styles} from './parts';
import {Icon} from './icons';
import {useTheme} from './theme';

const STEPS = [
  {id: 'filling', icon: 'pulse', text: 'Filling', lead: 'Jobadabra is filling these by itself. Nothing for you to do.', none: ['Nothing in progress']},
  {id: 'needs', icon: 'bell', text: 'Needs you', lead: 'These wait for you. Each one says what to do.', none: ['Nothing needs you', 'When an application needs an answer, a sign-in or your Submit, it shows here.']},
  {id: 'ready', icon: 'send', text: 'Ready to send', lead: 'Forms filled and saved for you, waiting for your Submit', none: ['Nothing ready to send']},
  {id: 'sent', icon: 'check-circle', text: 'Sent', lead: 'Sent in the last 7 days.', none: ['Nothing sent this week', 'Applications you send show here for 7 days.']},
];

export function Applying({away, state, fresh, steps, step, setStep, openForm, openJob, onSub, onPhone}) {
  const c = useTheme(), now = STEPS.find(each => each.id === step), off = state === 'offline', groups = steps[step];
  return (
    <View style={styles.grow}>
      <Head title="Applying" sub={fresh} busy={state === 'loading'} onSub={onSub} onPhone={onPhone} />
      <View style={{flexDirection: 'row', paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: c.line, marginBottom: 12}}>
        {STEPS.map(({id, icon, text}) => {
          const on = id === step, n = countOf(steps[id]), loud = id === 'needs';
          return (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected: on}} accessibilityLabel={n ? `${text}, ${n}` : text} onPress={() => setStep(id)}
              style={{flexGrow: 1, flexShrink: 1, alignItems: 'center', paddingHorizontal: 4, paddingTop: 4, paddingBottom: 9, marginBottom: -1, borderBottomWidth: 3, borderBottomColor: on ? c.signalSolid : 'transparent'}}>
              <View style={[styles.row, {gap: 5, height: 24}]}><Icon name={icon} color={on ? c.signal : c.muted} />{n ? <Badge n={n} loud={loud} /> : null}</View>
              <T numberOfLines={1} maxFontSizeMultiplier={1.15} style={{fontSize: 13, lineHeight: 19, fontWeight: '600', color: on ? c.signal : c.muted}}>{text}</T>
            </Pressable>);
        })}
      </View>
      {away ? <Away away={away} style={{marginHorizontal: 16, marginBottom: 12}} /> : null}
      {state === 'loading' ? <Loading height={112} /> : !countOf(groups) && !off ? <Empty icon={now.icon} title={now.none[0]} text={now.none[1]} /> : (
        <ScrollView contentContainerStyle={styles.list}>
          {off ? <Offline /> : null}
          {countOf(groups) ? <Muted style={{marginHorizontal: 4}}>{step === 'filling' && (away || groups.every(group => group.rows.every(row => row.waiting))) ? 'Your computer fills these when Jobadabra is open on it.' : now.lead}</Muted> : null}
          {groups.map((group, g) => <Group key={group.title || g} group={group} openJob={openJob} off={off} openForm={openForm} />)}
        </ScrollView>
      )}
    </View>
  );
}

/** One card of application rows, under its title when it has one. A press on a row opens its job. Focus draws the same card. */
export function Group({group, openJob, off, openForm}) {
  const c = useTheme();
  return (
    <Card style={{paddingVertical: 0}}>
      {group.title ? <View style={[styles.row, {gap: 8, paddingTop: 13, paddingBottom: 9}]}><T style={[styles.h3, styles.shrink]} accessibilityRole="header">{group.title}</T>{group.count ? <Count n={group.total ?? group.rows.length} /> : null}</View> : null}
      {group.rows.map((row, n) => {
        const inside = <><Logo company={row.company} /><View style={styles.grow}><Name>{row.title}</Name>{row.lines.map(line => <Muted key={line}>{line}</Muted>)}
          {row.mark || row.held ? <View style={styles.does}>{row.mark ? <View style={[styles.row, {gap: 5}]}><Icon name={row.mark[0]} color={c[row.mark[2]]} size={15} /><T style={[styles.pillText, {color: c[row.mark[2]]}]}>{row.mark[1]}</T></View> : null}{row.held ? <Button text="Open filled form" style={styles.right} off={off} onPress={openForm} /> : null}</View> : null}</View>
          {row.held ? null : <Icon name="chevron" color={c.muted} size={18} style={{alignSelf: 'center'}} />}</>;
        return <Pressable key={row.id} accessible={!row.held} accessibilityRole={row.held ? undefined : 'button'} onPress={() => openJob(row)} style={({pressed}) => [styles.row, {alignItems: 'flex-start', paddingVertical: 12, borderTopWidth: n || group.title ? 1 : 0, borderTopColor: c.line}, pressed && styles.dim]}>{inside}</Pressable>;
      })}
    </Card>
  );
}

export function Badge({n, loud}) {
  const c = useTheme();
  return <View style={[styles.center, {minWidth: 18, borderRadius: 99, paddingHorizontal: 5, backgroundColor: loud ? c.signalSolid : c.surface2, borderWidth: loud ? 0 : 1, borderColor: c.line}]}><T maxFontSizeMultiplier={1.1} style={{fontSize: 12, lineHeight: loud ? 18 : 16, fontWeight: '700', color: loud ? c.onSignal : c.ink2}}>{n}</T></View>;
}
