import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { BlurTargetView } from "expo-blur";
/** @type {{ targets: Record<string, React.RefObject<import("react-native").View>>, padding: number, register: (key: string, target: React.RefObject<import("react-native").View>) => () => void, setPadding: (value: number) => void }} */
const idle = { targets: {}, padding: 0, register: () => () => {}, setPadding: () => {} };
const Context = createContext(idle);
export function DockGlassProvider({ children }) {
 const [targets, setTargets] = useState({});
 const [padding, setPadding] = useState(0);
 const register = useCallback((key, target) => {
  setTargets(previous => previous[key] === target ? previous : { ...previous, [key]: target });
  return () => setTargets(previous => {
   if (previous[key] !== target) return previous;
   const next = { ...previous }; delete next[key]; return next;
  });
 }, []);
 const value = useMemo(() => ({ targets, padding, register, setPadding }), [targets, padding, register]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useDockGlass = () => useContext(Context);
function GlassScene({ route, children }) {
 const target = useRef(null);
 const { register } = useDockGlass();
 useLayoutEffect(() => {
  if (Platform.OS === "android") return register(route.key, target);
 }, [route.key, register]);
 // Only page content is captured: never include the blur view itself in its target.
 return Platform.OS === "android"
  ? <BlurTargetView ref={target} style={{ flex: 1 }}>{children}</BlurTargetView>
  : <View style={{ flex: 1 }}>{children}</View>;
}
export const renderGlassScene = props => <GlassScene {...props} />;

