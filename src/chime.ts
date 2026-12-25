import AsyncStorage from '@react-native-async-storage/async-storage';
import { soundControl } from './soundControl';
import * as player from './soundPlayer';

export const sound = soundControl(AsyncStorage, player);
export const needsSoundGesture = player.needsGesture;
export const listenForSound = () => player.listen(() => !sound.isMuted());
