import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(preference: boolean) {
  const [systemReduced, setSystemReduced] = useState(true);
  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      changed = true;
      setSystemReduced(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active && !changed) setSystemReduced(value);
    }).catch((error: unknown) => {
      console.warn('无法读取设备动态效果设置，暂时使用静态反馈。', error);
    });
    return () => { active = false; subscription?.remove(); };
  }, []);
  return preference || systemReduced;
}
