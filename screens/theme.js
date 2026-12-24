// The desktop's own colours (jobadabra desktop/renderer/tokens.css), light and dark, following the phone's setting.
import {useColorScheme} from 'react-native';

const LIGHT = {
  dark: false, bg: '#eef3f7', surface: '#ffffff', surface2: '#f8fafc', ink: '#0f1b2d', ink2: '#3a4a5e', muted: '#4c5d72', line: '#d3dde7', lineStrong: '#b8c4d3', buttonLine: '#a9b7c7',
  signal: '#8a5700', signalSolid: '#ffb224', onSignal: '#14110c', signalSoft: '#fff3d6', signalEdge: '#b87400',
  good: '#1f7a4d', goodBright: '#2e9e6a', goodSoft: '#e3f4ea', warn: '#9a6200', warnBright: '#f0a92b', warnSoft: '#fdf3dc', bad: '#b3261e', badBright: '#d0685a', badSoft: '#fbe6e4', info: '#2563b0', infoSoft: '#e8f0fb',
  seg: '#d3dde7', segOn: '#ffffff', logo: ['28%', '94%', '86%'],
};
const DARK = {
  dark: true, bg: '#0b1016', surface: '#121a23', surface2: '#17212c', ink: '#e8ecf0', ink2: '#c3ccd6', muted: '#93a1b0', line: '#223040', lineStrong: '#2f3f51', buttonLine: '#51657c',
  signal: '#ffb224', signalSolid: '#ffb224', onSignal: '#14110c', signalSoft: '#2a2111', signalEdge: '#ffb224',
  good: '#5fd39a', goodBright: '#5fd39a', goodSoft: '#0f2a1d', warn: '#f0b44b', warnBright: '#f0b44b', warnSoft: '#2a2211', bad: '#f07a70', badBright: '#f07a70', badSoft: '#2e1514', info: '#7aa7ec', infoSoft: '#122238',
  seg: '#17212c', segOn: '#2f3f51', logo: ['74%', '17%', '28%'],
};
export const useTheme = () => (useColorScheme() === 'dark' ? DARK : LIGHT);
