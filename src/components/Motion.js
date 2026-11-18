import React, { useEffect, useMemo, useState } from "react";
import { scheduleOnRN } from "react-native-worklets";
import { Pressable, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, { cancelAnimation, Easing, FadeIn, FadeInUp, FadeInDown, SlideInDown, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useMotion } from "../state/MotionProvider";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedSafeArea = Animated.createAnimatedComponent(SafeAreaView);
const ease = Easing.bezier(0.22, 1, 0.36, 1);
function useEntrance(preset, delay) {
 const { reduceMotion } = useMotion();
 return useMemo(() => {
  if (reduceMotion) return undefined;
  const builder = preset === "dock" ? SlideInDown.duration(260) : preset === "sheet" ? FadeInUp.duration(240) : preset === "menu" ? FadeInDown.duration(180) : FadeIn.duration(180);
  return builder.easing(ease).delay(Math.max(0, Math.min(delay, 120))).reduceMotion(ReduceMotion.System);
 }, [reduceMotion, preset, delay]);
}
export function MotionView({ children = undefined, style = undefined, preset = "card", delay = 0 }) {
 const entering = useEntrance(preset, delay);
 return <Animated.View entering={entering} style={style}>{children}</Animated.View>;
}
export function MotionSheet({ children = undefined, style = undefined, preset = "sheet", ...props }) {
 const entering = useEntrance(preset, 0);
 return <AnimatedSafeArea {...props} entering={entering} style={style}>{children}</AnimatedSafeArea>;
}
/** @param {import("react-native").PressableProps} props */
export function MotionPressable({ style, children, onPressIn, onPressOut, ...props }) {
 const { reduceMotion } = useMotion();
 const [pressed, setPressed] = useState(false);
 const scale = useSharedValue(1);
 const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
 useEffect(() => {
  if (reduceMotion) scale.set(1);
  return () => cancelAnimation(scale);
 }, [reduceMotion, scale]);
 return <AnimatedPressable {...props}
  style={[typeof style === "function" ? style({ pressed }) : style, animatedStyle]}
  onPressIn={event => {
   setPressed(true);
   if (!reduceMotion) scale.set(withTiming(0.97, { duration: 80, easing: ease, reduceMotion: ReduceMotion.System }));
   onPressIn?.(event);
  }}
  onPressOut={event => {
   setPressed(false);
   scale.set(withTiming(1, { duration: reduceMotion ? 0 : 140, easing: ease, reduceMotion: ReduceMotion.System }));
   onPressOut?.(event);
  }}>
  {typeof children === "function" ? children({ pressed }) : children}
 </AnimatedPressable>;
}


/** Keeps the native modal mounted while the panel moves back below the divider. */
export function DockMotionSheet({ open, onHidden, children = undefined, style = undefined, ...props }) {
 const { reduceMotion } = useMotion();
 const { height } = useWindowDimensions();
 const progress = useSharedValue(reduceMotion && open ? 1 : 0);
 const panelHeight = useSharedValue(height);
 const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.get()) * panelHeight.get() }] }));
 useEffect(() => {
  progress.set(withTiming(open ? 1 : 0, {
   duration: reduceMotion ? 0 : open ? 260 : 220,
   easing: ease,
   reduceMotion: ReduceMotion.System,
  }, finished => { if (finished && !open) scheduleOnRN(onHidden); }));
  return () => cancelAnimation(progress);
 }, [open, reduceMotion, onHidden, progress]);
 return <AnimatedSafeArea {...props} style={[style, animatedStyle]} onLayout={event => { panelHeight.set(event.nativeEvent.layout.height + 1); }}>{children}</AnimatedSafeArea>;
}
export function MotionBackdrop({ open, style = undefined }) {
 const { reduceMotion } = useMotion();
 const progress = useSharedValue(reduceMotion && open ? 1 : 0);
 const animatedStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
 useEffect(() => {
  progress.set(withTiming(open ? 1 : 0, { duration: reduceMotion ? 0 : open ? 260 : 220, easing: ease, reduceMotion: ReduceMotion.System }));
  return () => cancelAnimation(progress);
 }, [open, reduceMotion, progress]);
 return <Animated.View pointerEvents="none" style={[style, animatedStyle]} />;
}

