// Jobadabra on the iPhone: the shell around the app's screens. Today it holds one, the form (FormFlow.js).
import {StyleSheet} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import FormFlow from './FormFlow';

export default function App() {
  return <SafeAreaProvider style={styles.fill}><StatusBar style="light" /><FormFlow /></SafeAreaProvider>;
}

const styles = StyleSheet.create({fill: {flex: 1, backgroundColor: '#0b1016'}});
