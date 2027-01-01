// The desktop's own icons (jobadabra desktop/renderer/icons.js) as pictures, 24 points, coloured by the theme.
import {Image} from 'react-native';

const FILES = {
  'target': require('../assets/icons/target.png'),
  'briefcase': require('../assets/icons/briefcase.png'),
  'send': require('../assets/icons/send.png'),
  'chat': require('../assets/icons/chat.png'),
  'mic': require('../assets/icons/mic.png'),
  'chevron': require('../assets/icons/chevron.png'),
  'close': require('../assets/icons/close.png'),
  'bookmark': require('../assets/icons/bookmark.png'),
  'bookmark-on': require('../assets/icons/bookmark-on.png'),
  'pin': require('../assets/icons/pin.png'),
  'clock': require('../assets/icons/clock.png'),
  'tick': require('../assets/icons/tick.png'),
  'bang-circle': require('../assets/icons/bang-circle.png'),
  'external': require('../assets/icons/external.png'),
  'pulse': require('../assets/icons/pulse.png'),
  'bell': require('../assets/icons/bell.png'),
  'check-circle': require('../assets/icons/check-circle.png'),
  'paperclip': require('../assets/icons/paperclip.png'),
  'key': require('../assets/icons/key.png'),
  'phone': require('../assets/icons/phone.png'),
  'globe': require('../assets/icons/globe.png'),
};
export const Icon = ({name, color, size = 20, style}) => <Image source={FILES[name]} style={[{width: size, height: size, tintColor: color}, style]} accessible={false} />;
