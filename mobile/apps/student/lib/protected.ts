import { useLayoutEffect } from 'react';
import { NativeModules } from 'react-native';
let locks = 0;
export function useProtected(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    if (++locks === 1) NativeModules.RafeeqProximity?.protect?.(true);
    return () => {
      if (--locks === 0) NativeModules.RafeeqProximity?.protect?.(false);
    };
  }, [active]);
}
