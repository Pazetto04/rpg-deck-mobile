import React, { createContext, useContext, useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
const Context = createContext({ reduceMotion: true });
export function MotionProvider({ children }) {
 const [reduceMotion, setReduceMotion] = useState(true);
 useEffect(() => {
  let alive = true, changed = false;
  const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", value => { changed = true; if (alive) setReduceMotion(value); });
  void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive && !changed) setReduceMotion(value); }).catch(() => {});
  return () => { alive = false; listener?.remove(); };
 }, []);
 return <Context.Provider value={{ reduceMotion }}>{children}</Context.Provider>;
}
export const useMotion = () => useContext(Context);

