// Focus: what needs the person today, one next step each, then the applications that wait on them, then the new strong matches.
// In order: what needs the person, Up next, the filled forms, new strong matches. The whole of the first and third is on Applying: their headings go there.
import {useState} from 'react';
import {Pressable, ScrollView, View} from 'react-native';
import {Group} from './Applying';
import {Board} from './Board';
import {RowPresses} from './RowPresses';
import {FIRST, holds} from '../lib/board.mjs';
import {Away, Button, Card, Count, Empty, Head, Loading, Muted, Name, Offline, Pill, Ring, Source, T, styles} from './parts';
import {Icon} from './icons';
import {useTheme} from './theme';
import {NOT_SENT, WAITING} from '../lib/copy.mjs';
import {placeLine} from '../lib/lists.mjs';

/** One step of Up next or Suggestions, for an account that has moved or a computer that sends no board. */
function Row({item, off, done, does}) {
  const c = useTheme();
  return (
    <Card tone={item.tone === 'neutral' ? undefined : item.tone} style={[styles.row, {alignItems: 'flex-start', paddingVertical: 12}]}>
      <View style={[styles.center, {width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2}]}><Icon name={item.icon} color={c.ink2} /></View>
      <View style={styles.grow}>
        <Name>{item.title}</Name>{item.lines.map(line => <Muted key={line}>{line}</Muted>)}
        <View style={styles.does}>{item.pill ? <Pill text={item.pill} tone={item.tone} dot /> : null}<View style={[styles.row, styles.right, {gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end'}]}>
          <RowPresses item={item} done={done} />
          {item.button ? <Button text={item.button} off={off && item.does !== 'job'} onPress={() => does(item)} /> : null}
        </View></View>
        {item.onMac ? <Muted style={{marginTop: 6}}>Finish this on your computer</Muted> : null}
      </View>
    </Card>
  );
}

export function Focus({live, made, away, state, fresh, next, needs, ready, matches, does, done, openJob, openRow, openStep, openForm, onSub, onPhone, board, boardMade, press, suggestions = []}) {
  const c = useTheme(), [all, setAll] = useState(false), few = all ? suggestions : suggestions.slice(0, FIRST), off = state === 'offline', mail = live?.mail || [];
  const filled = holds(board), onBoard = !!board && (filled || (!next.length && !suggestions.length));
  const none = !next.length && !suggestions.length && !needs.total && !ready.total && !matches.length && !mail.length;
  const section = (title, step, {groups, total}) => (total ? (
    <View style={{gap: 10}}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${total}`} onPress={() => openStep(step)} style={({pressed}) => [styles.row, {gap: 8, marginLeft: 4, marginTop: 4}, pressed && styles.dim]}>
        <T style={[styles.h2, styles.shrink]}>{title}</T><Count n={total} /><Icon name="chevron" color={c.muted} size={18} />
      </Pressable>
      {groups.map((group, g) => <Group key={group.title || g} group={group} openJob={openRow} off={off} openForm={openForm} />)}
    </View>) : null);
  return (
    <View style={styles.grow}>
      <Head title="Focus" sub={fresh} busy={state === 'loading'} onSub={onSub} onPhone={onPhone} />
      {state === 'loading' ? <Loading /> : !filled && none && !off && !away ? <Empty icon="target" title="Nothing needs you" text="You’re up to date. A good moment to apply to a few more jobs." /> : (
        <ScrollView contentContainerStyle={styles.list}>
          {off ? <Offline /> : null}
          {away ? <Away away={away} /> : null}
          {mail.length ? <Source title="New from Always on" when={live.pill} tone={live.fresh ? 'good' : undefined} /> : null}
          {mail.map(one => (
            <Card key={one.id} tone={one.tone}><Name>{one.title}</Name>{one.who ? <Muted>{one.who}</Muted> : null}{one.line ? <T style={{marginTop: 6}}>{one.line}</T> : null}</Card>
          ))}
          {mail.length && made && (filled || next.length || needs.total || ready.total || matches.length) ? <Source title="From your computer" when={made} tone="warn" /> : null}
          {onBoard ? <Board board={board} made={boardMade} off={off} press={press} done={done} /> : null}
          {section('Needs you', 'needs', needs)}
          {!onBoard && next.length ? <View style={[styles.row, {gap: 8, marginLeft: 4}]}><T style={[styles.h2, styles.shrink]} accessibilityRole="header">Up next</T><Count n={next.length} /></View> : null}
          {(onBoard ? [] : next).map(item => (
            <Row key={item.id} item={item} off={off} done={done} does={does} />))}
          {!onBoard && few.length ? <View style={[styles.row, {justifyContent: 'space-between', marginLeft: 4, marginTop: 4}]}><T style={[styles.h2, styles.shrink]} accessibilityRole="header">Suggestions</T><Muted>{`${few.length} of ${suggestions.length}`}</Muted></View> : null}
          {(onBoard ? [] : few).map(item => <Row key={item.id} item={item} off={off} done={done} does={does} />)}
          {!onBoard && suggestions.length > FIRST ? <Button text={all ? 'Show fewer' : `Show all ${suggestions.length}`} kind="plain" onPress={() => setAll(!all)} /> : null}
          {section('Ready to send', 'ready', ready)}
          {matches.length ? <View style={[styles.row, {gap: 8, marginLeft: 4, marginTop: 4}]}><T style={[styles.h2, styles.shrink]} accessibilityRole="header">Strong matches to look at</T><Count n={matches.length} quiet /></View> : null}
          {matches.length ? <Card style={{paddingVertical: 0}}>{matches.map((job, n) => (
            <Pressable key={job.id} accessibilityRole="button" onPress={() => openJob(job)} style={({pressed}) => [styles.row, {paddingVertical: 12, borderTopWidth: n ? 1 : 0, borderTopColor: c.line}, pressed && styles.dim]}>
              <Ring fit={job.fit} /><View style={styles.grow}><Name>{job.title}</Name><Muted>{[job.company, job.mode === 'Remote' ? job.mode : placeLine(job.place)].filter(Boolean).join(' · ')}</Muted>{job.waiting ? <Muted>{job.unsent ? NOT_SENT : WAITING}</Muted> : null}</View><Icon name="chevron" color={c.muted} size={18} />
            </Pressable>))}</Card> : null}
        </ScrollView>
      )}
    </View>
  );
}
