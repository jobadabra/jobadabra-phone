// The pieces the three screens share. Each takes its colours from the theme `c`.
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';
import {logoOf} from '../lib/lists.mjs';
import {Icon} from './icons';
import {useTheme} from './theme';

/** Text grows with the iPhone's setting up to the top of its normal slider, not to the accessibility sizes (owner, 1 January 2027: "we should not allow for such big fontsize"). */
export const GROWS = 1.35;
/** A caller's limit may only lower the shared one. Anything else, 0 included (React Native reads it as no limit), is the shared one. */
export const limitOf = asked => (asked > 0 ? Math.min(asked, GROWS) : GROWS);
export const T = ({style, children, ...more}) => { const c = useTheme(); return <Text {...more} maxFontSizeMultiplier={limitOf(more.maxFontSizeMultiplier)} style={[{color: c.ink, fontSize: 15, lineHeight: 21}, style]}>{children}</Text>; };
export const Muted = ({style, children, ...more}) => { const c = useTheme(); return <T style={[{color: c.muted, fontSize: 14, lineHeight: 20}, style]} {...more}>{children}</T>; };
export const Name = ({children}) => <T style={styles.name}>{children}</T>;

/** A screen's title and, under it, how fresh its list is. `onSub`: only the example build's way through the states. `onPhone`: opens the page of this phone's connection. */
export function Head({title, sub, busy, onSub, onPhone}) {
  const c = useTheme();
  return (
    <View style={[styles.head, onPhone && {paddingRight: 76}]}>
      <T style={styles.h1} accessibilityRole="header">{title}</T>
      <Pressable disabled={!onSub} onPress={onSub} hitSlop={10} style={styles.sub}>{busy ? <ActivityIndicator size="small" color={c.signalSolid} /> : null}<Muted>{sub}</Muted></Pressable>
      {onPhone ? <View style={styles.phone}><IconButton icon="phone" label="This phone’s connection" onPress={onPhone} /></View> : null}
    </View>
  );
}
export function Pill({text, tone = 'neutral', icon, dot}) {
  const c = useTheme(), ink = tone === 'neutral' ? c.ink2 : c[tone];
  return (
    <View style={[styles.pill, {backgroundColor: tone === 'neutral' ? c.surface2 : c[`${tone}Soft`]}, tone === 'neutral' && {borderWidth: 1, borderColor: c.line}]}>
      {dot ? <View style={[styles.dot, {backgroundColor: ink}]} /> : null}{icon ? <Icon name={icon} color={ink} size={14} /> : null}
      <T style={[styles.pillText, {color: ink}]}>{text}</T>
    </View>
  );
}
/** `kind`: key = a row's one next step (outlined), solid = the screen's own single main action, plain = beside it. */
export function Button({text, kind = 'key', onPress, off, style, label}) {
  const c = useTheme(), look = {key: [c.signalEdge, 'transparent', c.signal], solid: [c.signalSolid, c.signalSolid, c.onSignal], plain: [c.buttonLine, 'transparent', c.ink]}[kind];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled: !!off}} disabled={off} onPress={onPress}
      style={({pressed}) => [styles.button, {borderColor: off ? c.line : look[0], backgroundColor: off ? 'transparent' : look[1]}, (off || pressed) && styles.dim, style]}>
      <T style={[styles.buttonText, {color: off ? c.muted : look[2]}]}>{text}</T>
    </Pressable>
  );
}
/** `quiet`: a small grey picture with no box, for a press that is not the card's main one; the room for the finger stays the same. */
export function IconButton({icon, label, on, onPress, size = 44, quiet}) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: !!on}} onPress={onPress}
      style={({pressed}) => [styles.iconButton, {width: size, height: size, borderColor: on ? c.signalEdge : c.buttonLine, backgroundColor: on ? c.signalSoft : 'transparent'}, quiet && {borderWidth: 0, backgroundColor: 'transparent'}, pressed && styles.dim]}>
      <Icon name={icon} color={quiet ? c.muted : on ? c.signal : c.ink2} size={quiet ? 18 : undefined} />
    </Pressable>
  );
}
/** The fit, as the desktop draws it: a ring filled to its number. Two halves of a circle, each turned behind its own half of the box. */
export function Ring({fit, size = 46}) {
  const c = useTheme(), tone = fit >= 70 ? 'good' : fit >= 50 ? 'warn' : 'bad', ink = c[`${tone}Bright`], deg = Math.max(0, Math.min(100, fit)) * 3.6;
  const half = turn => ({position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 4, borderColor: 'transparent', borderTopColor: ink, borderRightColor: ink, transform: [{rotate: `${turn}deg`}]});
  return (
    <View style={[styles.center, {width: size, height: size}]} accessible accessibilityLabel={`${fit} match`}>
      <View style={[StyleSheet.absoluteFill, {borderRadius: size / 2, borderWidth: 4, borderColor: c[`${tone}Soft`]}]} />
      <View style={{position: 'absolute', left: size / 2, top: 0, width: size / 2, height: size, overflow: 'hidden'}}><View style={[half(Math.min(deg, 180) - 135), {left: -size / 2}]} /></View>
      {deg > 180 ? <View style={{position: 'absolute', left: 0, top: 0, width: size / 2, height: size, overflow: 'hidden'}}><View style={half(deg - 135)} /></View> : null}
      <T maxFontSizeMultiplier={1.2} style={{fontSize: size * 0.33, lineHeight: size * 0.42, fontWeight: '700'}}>{fit}</T>
    </View>
  );
}
export function Logo({company}) {
  const c = useTheme(), {text, hue} = logoOf(company), [ink, back, line] = c.logo;
  return <View style={[styles.logo, {backgroundColor: `hsl(${hue}, 55%, ${back})`, borderColor: `hsl(${hue}, 45%, ${line})`}]}><T maxFontSizeMultiplier={1.2} style={{fontSize: 14, fontWeight: '700', color: `hsl(${hue}, 55%, ${ink})`}}>{text}</T></View>;
}
export function Card({children, style, tone}) {
  const c = useTheme();
  return <View style={[styles.card, {backgroundColor: c.surface, borderColor: c.line}, tone && {borderLeftWidth: 4, borderLeftColor: c[`${tone}Bright`]}, style]}>{children}</View>;
}
/** Where a part of a list comes from, and how fresh it is. */
export function Source({title, when, tone}) {
  return <View style={[styles.row, {justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginHorizontal: 4}]}><T style={styles.strong} accessibilityRole="header">{title}</T><Pill text={when} tone={tone} /></View>;
}
export function Offline() {
  const c = useTheme();
  return <Card tone="warn" style={styles.offline}><Icon name="globe" color={c.warn} /><View style={styles.grow}><T style={styles.strong}>Can’t reach Jobadabra</T><Muted>Your internet or our server is not answering. It connects again by itself.</Muted></View></Card>;
}
/** What came from the computer is old (lib/copy.mjs awayOf). */
export function Away({away, style}) {
  return <Card tone="warn" style={style}><T style={styles.strong}>{away.title}</T><Muted>{away.text}</Muted></Card>;
}
export function Empty({icon, title, text}) {
  const c = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.tile, {backgroundColor: c.surface, borderColor: c.line}]}><Icon name={icon} color={c.muted} size={27} /></View>
      <T style={styles.emptyTitle}>{title}</T>{text ? <Muted style={styles.emptyText}>{text}</Muted> : null}
    </View>
  );
}
export function Loading({height = 130}) {
  const c = useTheme(), bone = (width, tall = 13, more) => <View style={[{width, height: tall, borderRadius: 7, backgroundColor: c.line, opacity: 0.75}, more]} />;
  return <View style={styles.list} accessibilityElementsHidden>{[0, 1, 2, 3].map(n => <Card key={n} style={[styles.row, {height, alignItems: 'flex-start'}]}>{bone(44, 44, {borderRadius: 12})}<View style={[styles.grow, {gap: 11, paddingTop: 5}]}>{bone('78%')}{bone('52%')}{bone('34%')}</View></Card>)}</View>;
}
export const Count = ({n, quiet}) => { const c = useTheme(); return <View style={[styles.count, {backgroundColor: quiet ? c.infoSoft : c.warnSoft}]}><T maxFontSizeMultiplier={1.2} style={[styles.pillText, {color: quiet ? c.info : c.warn}]}>{n}</T></View>; };

export const styles = StyleSheet.create({
  grow: {flex: 1, minWidth: 0}, row: {flexDirection: 'row', alignItems: 'center', gap: 12}, center: {alignItems: 'center', justifyContent: 'center'}, dim: {opacity: 0.65}, shrink: {flexShrink: 1}, strong: {fontWeight: '600'},
  list: {paddingHorizontal: 16, paddingBottom: 20, gap: 12},
  phone: {position: 'absolute', right: 16, top: 8},
  head: {paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12}, h1: {fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6}, sub: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 20},
  h2: {fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2}, h3: {fontSize: 16, lineHeight: 22, fontWeight: '700'},
  name: {fontSize: 16, lineHeight: 21, fontWeight: '600'},
  card: {borderWidth: 1, borderRadius: 14, padding: 14},
  pill: {flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3}, pillText: {fontSize: 13, lineHeight: 18, fontWeight: '600'}, dot: {width: 6, height: 6, borderRadius: 3},
  button: {minHeight: 44, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center'}, buttonText: {fontWeight: '600'},
  iconButton: {borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center'},
  logo: {width: 40, height: 40, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center'},
  offline: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12},
  empty: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 44, paddingBottom: 40, gap: 8}, emptyTitle: {fontSize: 19, lineHeight: 25, fontWeight: '700', textAlign: 'center'}, emptyText: {fontSize: 15, lineHeight: 22, textAlign: 'center'},
  tile: {width: 60, height: 60, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 8},
  count: {borderRadius: 99, paddingHorizontal: 9, paddingVertical: 1},
  // A row's mark on the left and its one button on the right; with large text the button goes under the mark.
  does: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 9}, right: {marginLeft: 'auto'},
});
