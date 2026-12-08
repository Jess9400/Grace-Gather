import { useCallback, useEffect, useState } from "react";
import { Animated, AppState, Image, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { Asset } from "expo-asset";
import { artworkBox, artworkHasTourTarget, artworkPoints, artworkStage, visibleArtworkTourPoint, type ChurchArt } from "../lib/church-art";
import type { ChurchPlace } from "../lib/church-scene";
import { setChurchSnapshot } from "../lib/church-room";
import { useReducedMotion } from "../lib/use-reduced-motion";
import type { PlaceLabel } from "./ChurchScene";
import LivingArtwork from "./LivingArtwork";
import { startChurchTour } from "../lib/church-tour";

const ART = {
  catholic: require("../../assets/church/scenes/catholic.jpg"),
  orthodox: require("../../assets/church/scenes/orthodox.jpg"),
  protestant: require("../../assets/church/scenes/protestant.jpg"),
};
const NIGHT_ART = {
  catholic: require("../../assets/church/scenes/catholic-night.jpg"),
  orthodox: require("../../assets/church/scenes/orthodox-night.jpg"),
  protestant: require("../../assets/church/scenes/protestant-night.jpg"),
};
const TOUR_ORDER: ChurchPlace[] = ["pray", "confession", "gather", "bible", "candles", "pews", "wreath"];

/** The sanctuary artwork, with accessible tap targets and a guided tour. */
export default function LivingChurchScene({
  art, places, night, light, paused, deferAnimation, tour, bottomInset, allowPlaceNavigation = true,
  onTourDone, onTourPlace, onPlace, onFailure, accessibilityLabel,
}: {
  art: ChurchArt;
  places: PlaceLabel[];
  night: boolean;
  /**
   * EXPLORATION: the person's own light, 0 (day) to 1 (candlelight). The
   * scene is drawn as before for `night`, and the other picture is laid over
   * it so the two blend smoothly as a finger slides.
   */
  light?: number | null;
  paused: boolean;
  deferAnimation?: boolean;
  tour: boolean;
  bottomInset: number;
  allowPlaceNavigation?: boolean;
  onTourDone: () => void;
  onTourPlace: (place: ChurchPlace | null) => void;
  onPlace: (place: ChurchPlace, point?: { x: number; y: number }) => void;
  onFailure: () => void;
  accessibilityLabel: string;
}) {
  const reduced = useReducedMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [readyArt, setReadyArt] = useState<string | null>(null);
  const [focused, setFocused] = useState(true);
  const [active, setActive] = useState(AppState.currentState === "active");
  const [touring, setTouring] = useState<ChurchPlace | null>(null);
  const [shown] = useState(() => new Animated.Value(0));
  const artKey = `${art}:${night ? "night" : "day"}`;
  const source = night ? NIGHT_ART[art] : ART[art];
  const ready = readyArt === artKey;
  const laidOut = size.width > 0 && size.height > 0;
  const stage = artworkStage(size.width, size.height);
  const keys = places.map((place) => place.key).join(",");

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => sub.remove();
  }, []);

  // The room strips and walk-in transitions use this same covered image.
  useEffect(() => {
    if (!ready || !size.width || !size.height) return;
    try {
      const asset = Asset.fromModule(source);
      const uri = asset.localUri ?? asset.uri;
      if (uri) setChurchSnapshot({ uri, width: size.width, height: size.height, points: artworkPoints(art, size.width, size.height), artStage: artworkStage(size.width, size.height), night, nightArtwork: night });
    } catch {
      // The church remains usable even if an optional room strip is unavailable.
    }
  }, [art, night, ready, size, source]);

  useEffect(() => {
    if (!ready || !laidOut || !tour) return;
    const order = (keys.split(",") as ChurchPlace[]).filter(Boolean).sort((a, b) => TOUR_ORDER.indexOf(a) - TOUR_ORDER.indexOf(b));
    const fade = reduced ? 0 : 400;
    const stop = startChurchTour(order, {
      fadeMs: fade,
      onStep: (next) => {
        setTouring(next); onTourPlace(next); shown.setValue(0);
        Animated.timing(shown, { toValue: 1, duration: fade, useNativeDriver: true }).start();
      },
      onFadeOut: () => Animated.timing(shown, { toValue: 0, duration: fade, useNativeDriver: true }).start(),
      onDone: () => { setTouring(null); onTourDone(); },
    });
    return () => { stop(); shown.stopAnimation(); setTouring(null); };
  }, [keys, laidOut, onTourDone, onTourPlace, ready, reduced, shown, tour]);

  const current = touring ? visibleArtworkTourPoint(art, touring, size.width, size.height, bottomInset) : null;
  return (
    <View accessibilityLabel={accessibilityLabel} style={styles.scene}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <View style={[styles.artStage, { left: stage.left, width: stage.width }]} pointerEvents="none">
        <Image key={artKey} source={source} resizeMode="cover" style={styles.artwork} accessible={false}
          onLoad={() => setReadyArt(artKey)} onError={onFailure} />
      </View>
      {ready && !deferAnimation && <LivingArtwork key={artKey} art={art} source={source} running={focused && active && !paused} night={night} still={reduced} />}
      {ready && typeof light === "number" && (
        <View style={[styles.artStage, { left: stage.left, width: stage.width }]} pointerEvents="none">
          <Image source={night ? ART[art] : NIGHT_ART[art]} resizeMode="cover" accessible={false}
            style={[styles.artwork, { opacity: night ? 1 - light : light }]} />
        </View>
      )}
      {ready && !paused && laidOut && allowPlaceNavigation && [...places]
        .filter((place) => artworkHasTourTarget(art, place.key))
        .sort((a, b) => {
          const first = artworkBox(art, a.key, size.width, size.height);
          const second = artworkBox(art, b.key, size.width, size.height);
          return second.width * second.height - first.width * first.height;
        })
        .map((place) => {
          const box = artworkBox(art, place.key, size.width, size.height);
          const point = visibleArtworkTourPoint(art, place.key, size.width, size.height, bottomInset) ?? undefined;
          return (
            <Pressable
              key={place.key}
              accessibilityRole="button"
              accessibilityLabel={place.label}
              accessibilityHint={place.hint}
              onPress={() => onPlace(place.key, point)}
              style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height }}
            />
          );
        })}
      {ready && size.width > 0 && (
        <>
          {tour && current && <Animated.View pointerEvents="none" style={[styles.pointer, { left: current.x - 24, top: current.y - 66, opacity: shown }]}>
            <Ionicons name="arrow-down" size={28} color="#F3D39D" />
          </Animated.View>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden", backgroundColor: "#211B16" },
  artwork: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  artStage: { position: "absolute", top: 0, bottom: 0, overflow: "hidden" },
  pointer: { position: "absolute", width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#D6AE6D", backgroundColor: "rgba(80,51,65,0.94)", alignItems: "center", justifyContent: "center" },
});
