import HomeToday from "../../components/HomeToday";
import AccountMenuContent from "../../components/AccountMenuContent";
import { BlurView, BlurTargetView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "expo-router/tabs";
import MemberAvatar from "../../components/MemberAvatar";
import NotificationBell from "../../components/NotificationBell";
import { useReducedMotion } from "../../lib/use-reduced-motion";
import { useInterfaceCopy } from "../../lib/use-interface-copy";
import {
  useCallback,
  useEffect,
  useState,
  useRef,
  type ComponentRef,
} from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  ScrollView,
  Modal,
  Easing,
  useWindowDimensions,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Button, Body, colors, serif } from "../../components/quiet-ui";
import type { PlaceLabel } from "../../components/ChurchScene";
import LivingChurchScene from "../../components/LivingChurchScene";
import { useLightTouch } from "../../components/LightTouch";
import HomeCardEditor, { HomeShortcuts, holdHint } from "../../components/HomeCardEditor";
import { useAdaptive } from "../../lib/adaptive";
import ChurchEntrance from "../../components/ChurchEntrance";
import OrthodoxEntrance from "../../components/OrthodoxEntrance";
import HomeNotice from "../../components/HomeNotice";
import { useApp } from "../../lib/state";
import { churchCopy, type ChurchWord } from "../../lib/church-copy";
import {
  adventWeekFor,
  isEvening,
  isProtestant,
  isOrthodox,
  welcomesCandles,
} from "../../lib/church-calendar";
import { loadCandles } from "../../lib/candles";
import {
  markEntered,
  shouldShowEntrance,
  consumeChurchTour,
} from "../../lib/church-entrance";
import { loadSoundOn, saveSoundOn, holdAmbience } from "../../lib/church-audio";
import {
  getChurchSnapshot,
  isRoomPlace,
  setWalker,
  walkInCrop,
  type RoomPlace,
} from "../../lib/church-room";

import type { ChurchPlace } from "../../lib/church-scene";
import type { ChurchArt } from "../../lib/church-art";
import { firstChurchVisit } from "../../lib/church-tools";
import { StepCheckIn } from "../../components/SmallStep";
import { useChurchPresence } from "../../lib/church-presence";
import BrandMark from "../../components/BrandMark";
import OneLine from "../../components/OneLine";
import { track } from "../../lib/analytics";
import { offerOnHome } from "../../lib/first-entry-offer";

// The same church entrance with plain modern doors in a smooth wall, for
// Protestants, to whom stone arches and iron-strapped doors feel pretentious.
function ProtestantEntrance(
  props: Omit<React.ComponentProps<typeof ChurchEntrance>, "modern">,
) {
  return <ChurchEntrance {...props} modern />;
}

const ROUTES: Record<Exclude<ChurchPlace, "wreath">, string> = {
  candles: "/candle",
  confession: "/(tabs)/confession",
  bible: "/(tabs)/bible",
  gather: "/(tabs)/gatherings",
  pews: "/(tabs)/diary",
  pray: "/pray",
};
const THEMES: ChurchWord[] = ["hope", "peaceWeek", "joy", "love"];
const presentCount = (count: number | null) => count !== null && count >= 1;

export default function Home() {
  const { profile, saveProfile } = useApp();
  const tr = useInterfaceCopy();
  const insets = useSafeAreaInsets();
  const tabHeight = useBottomTabBarHeight();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const compactChrome = screenHeight - insets.top - tabHeight < 620;
  // Walking into a place: the church glides toward it while the words fade,
  // then its screen opens. Coming back to Home walks out again.
  const [walk] = useState(() => new Animated.Value(0));
  const [chrome] = useState(() => new Animated.Value(1));
  const [walkTo, setWalkTo] = useState<{
    x: number;
    y: number;
    zoom: number;
    dx: number;
    dy: number;
  } | null>(null);
  const walked = useRef(false);
  const arrive = useRef<null | (() => void)>(null);
  // A walk in is under way: further taps wait, so a place never opens twice.
  const walking = useRef(false);
  const atHome = useRef(true);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTarget = useRef<ComponentRef<typeof View> | null>(null);
  const reduced = useReducedMotion();
  const [invitation, setInvitation] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [invitationOpacity] = useState(() => new Animated.Value(0));
  const candlesAllowed = welcomesCandles(profile);
  // The Pray and Candle icons follow the church the person chose (every one
  // but Protestant), not the "Candle recommendations" switch, which is about
  // what the journal suggests. Someone who turned candles on gets them too.
  const iconRow = candlesAllowed || !isProtestant(profile);
  const t = (key: ChurchWord) => churchCopy(profile.language, key);
  const params = useLocalSearchParams<{ advent?: string; present?: string }>();
  const preview =
    __DEV__ && params.advent
      ? Math.max(0, Math.min(4, Number(params.advent) || 0))
      : undefined;
  const plain = isProtestant(profile);
  const churchArt: ChurchArt = isOrthodox(profile)
    ? "orthodox"
    : plain
      ? "protestant"
      : "catholic";
  // The Russian Orthodox church has its own entrance and icon prayer corner.
  const eastern = isOrthodox(profile) && profile.language === "ru";
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(clock);
  }, []);
  const autoNight =
    profile.churchLighting === "night" ||
    (profile.churchLighting !== "day" && isEvening(now));
  // EXPLORATION: the person's own light, set by sliding a finger on the
  // church. While the finger moves it is held here; on release it is saved.
  const [mine, changeMine] = useAdaptive();
  const [slidingLight, setSlidingLight] = useState<number | null>(null);
  const ownLight = slidingLight ?? mine.light;
  const lightLevel = ownLight ?? (autoNight ? 1 : 0);
  const night = ownLight === null ? autoNight : ownLight >= 0.5;
  const lightTouch = useLightTouch({
    level: lightLevel,
    onChange: setSlidingLight,
    onRelease: (level) => {
      changeMine({ light: level });
      setSlidingLight(null);
    },
  });
  const [editingCard, setEditingCard] = useState(false);
  const [entrance, setEntrance] = useState(shouldShowEntrance);
  const [aboutAdvent, setAboutAdvent] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [tour, setTour] = useState(false);
  const [firstTour, setFirstTour] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [hasExplored, setHasExplored] = useState(false);
  const [tourPlace, setTourPlace] = useState<ChurchPlace | null>(null);
  const [soundOn, setSoundOn] = useState<boolean | null>(null);
  const [focused, setFocused] = useState(true);
  const live = useChurchPresence(focused && !entrance);
  // Development preview of the count (e.g. /?present=30); never in release.
  const present =
    __DEV__ && params.present ? Number(params.present) || null : live;
  const [presenceOpacity] = useState(() => new Animated.Value(0));
  const [presenceVisible, setPresenceVisible] = useState(false);
  const hasPresence = presentCount(present);
  useEffect(() => {
    if (!focused || entrance || !hasPresence) {
      presenceOpacity.setValue(0);
      return;
    }
    const fade = Animated.sequence([
      Animated.delay(5000),
      Animated.timing(presenceOpacity, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]);
    const show = requestAnimationFrame(() => {
      presenceOpacity.setValue(1);
      setPresenceVisible(true);
      fade.start(({ finished }) => {
        if (finished) setPresenceVisible(false);
      });
    });
    return () => {
      cancelAnimationFrame(show);
      fade.stop();
    };
  }, [focused, entrance, hasPresence, presenceOpacity]);
  useEffect(() => {
    void loadCandles();
    void loadSoundOn().then(setSoundOn);
    // A new person finds the church controls open on their first visit.
    void firstChurchVisit().then((first) => {
      if (first) setToolsOpen(true);
    });
  }, []);
  const startTour = useCallback((first: boolean) => {
    setInvitation(false);
    setDismissed(true);
    setFirstTour(first);
    setTour(true);
  }, []);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setFocused(true);
      void loadSoundOn().then((on) => {
        if (active) setSoundOn(on);
      });
      const requestedTour = consumeChurchTour();
      if (requestedTour) startTour(requestedTour === "first");
      atHome.current = true;
      walking.current = false;
      if (settle.current) clearTimeout(settle.current);
      // Whatever happened on the way back, Home ends up whole: the picture
      // at rest and its controls showing.
      const rest = () => {
        if (!active || walking.current) return;
        walk.setValue(0);
        chrome.setValue(1);
        setWalkTo(null);
      };
      if (walked.current) {
        walked.current = false;
        Animated.parallel([
          Animated.timing(walk, {
            toValue: 0,
            duration: 760,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(chrome, {
            toValue: 1,
            duration: 420,
            delay: 380,
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished && active && !walking.current) setWalkTo(null);
        });
        settle.current = setTimeout(rest, 1500);
      } else rest();
      return () => {
        active = false;
        atHome.current = false;
        if (settle.current) clearTimeout(settle.current);
        setFocused(false);
      };
    }, [walk, chrome, startTour]),
  );
  // Start the walk once its target has been laid out.
  useEffect(() => {
    const go = arrive.current;
    if (!walkTo || !go) return;
    arrive.current = null;
    Animated.parallel([
      Animated.timing(chrome, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(walk, {
        toValue: 1,
        duration: 850,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Home was left during the walk (another screen opened): do not open
      // this place on top of it.
      if (!atHome.current) {
        walking.current = false;
        return;
      }
      go();
      // If nothing opened after all, walk back out instead of leaving the
      // church zoomed in with its controls hidden.
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(() => {
        walking.current = false;
        if (!atHome.current) return;
        walked.current = false;
        Animated.parallel([
          Animated.timing(walk, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(chrome, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished && !walking.current) setWalkTo(null);
        });
      }, 1600);
    });
  }, [walkTo, walk, chrome]);
  const enter = (
    place: RoomPlace,
    go: () => void,
    point?: { x: number; y: number },
  ) => {
    if (walking.current) return;
    const at = point ?? getChurchSnapshot()?.points[place];
    if (reduced || sceneFailed || !at) {
      // No walk to show: still ignore a quick second tap, so the place
      // never opens twice.
      walking.current = true;
      setTimeout(() => {
        walking.current = false;
      }, 800);
      return go();
    }
    const stage = getChurchSnapshot() ?? {
      width: screenWidth,
      height: screenHeight,
    };
    const crop = walkInCrop(place, insets.top, at, stage, screenWidth);
    walked.current = true;
    walking.current = true;
    arrive.current = go;
    // Scaling about the place leaves it where it is; then slide the picture
    // to where the room's strip will show it.
    setWalkTo({
      x: at.x,
      y: at.y,
      zoom: crop.zoom,
      dx: crop.left - at.x * (1 - crop.zoom),
      dy: crop.top - at.y * (1 - crop.zoom),
    });
  };
  // The tab bar walks in from Home too (to the lectern, side door or window).
  const enterRef = useRef(enter);
  useEffect(() => {
    enterRef.current = enter;
  });
  useFocusEffect(
    useCallback(() => {
      if (entrance) return;
      return setWalker((place, go) => {
        if (!firstTour) enterRef.current(place, go);
        return true;
      });
    }, [entrance, firstTour]),
  );
  // Exploration is optional and never runs underneath the welcome invitation.
  const touring = tour && focused && !entrance && !invitation;
  // After a calm first journal entry, Pro is offered once, gently, when the
  // person is back in the church (never during the doors or the tour).
  useEffect(() => {
    if (!focused || entrance || touring) return;
    let active = true;
    const wait = setTimeout(() => void offerOnHome(() => active).catch(() => {}), 1500);
    return () => { active = false; clearTimeout(wait); };
  }, [focused, entrance, touring]);
  useEffect(() => {
    if (entrance || !focused || dismissed || tour) return;
    const timer = setTimeout(() => setInvitation(true), reduced ? 0 : 1000);
    return () => clearTimeout(timer);
  }, [entrance, focused, dismissed, tour, reduced]);
  useEffect(() => {
    const animation = Animated.timing(invitationOpacity, {
      toValue: invitation ? 1 : 0,
      duration: reduced ? 0 : 600,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [invitation, invitationOpacity, reduced]);
  const dismissInvitation = () => {
    setInvitation(false);
    setDismissed(true);
  };
  const journal = () => {
    dismissInvitation();
    enter("pews", () => router.push("/(tabs)/diary"));
  };
  // Calm church sound on Home, after the doors, unless muted. The rooms keep
  // it playing softly; other screens let it fade out.
  useEffect(() => {
    if (entrance || !focused || !soundOn) return;
    return holdAmbience("full");
  }, [entrance, focused, soundOn]);
  const endTour = useCallback(() => {
    setTour(false);
    setFirstTour(false);
    setHasExplored(true);
    // The welcome card follows every tour, the first one included.
    setInvitation(true);
  }, []);
  // A tour that cannot play (the drawing failed) or stalls never traps
  // anyone: it ends by itself.
  useEffect(() => {
    if (!touring) return;
    const timer = setTimeout(endTour, sceneFailed ? 0 : 60000);
    return () => clearTimeout(timer);
  }, [touring, sceneFailed, endTour]);

  const week = adventWeekFor(profile, now, preview);
  const theme = week > 0 && plain ? ` · ${t(THEMES[week - 1])}` : "";
  // The journal opens from "Talk to God". The Orthodox artwork also marks
  // the Bible stand and central doors in the guided tour.
  const places: (PlaceLabel & { sub: ChurchWord })[] = [
    ...(eastern
      ? [
          {
            key: "pray" as const,
            label: t("pray"),
            hint: t("praySub"),
            sub: "praySub" as const,
          },
        ]
      : []),
    ...(!candlesAllowed
      ? []
      : [
          {
            key: "candles" as const,
            label: t("candles"),
            hint: t("candlesSub"),
            sub: "candlesSub" as const,
          },
        ]),
    plain
      ? {
          key: "confession",
          label: t("unburden"),
          hint: t("unburdenSub"),
          sub: "unburdenSub",
        }
      : {
          key: "confession",
          label: t("confession"),
          hint: t("confessionSub"),
          sub: "confessionSub",
        },
    {
      key: "bible",
      label: t("bible"),
      hint: t("bibleSub"),
      sub: "bibleSub",
    },
    ...([
          {
            key: "gather",
            label: t("gather"),
            hint: t("gatherSub"),
            sub: "gatherSub",
            live: true,
          },
          { key: "pews", label: t("pews"), hint: t("pewsSub"), sub: "pewsSub" },
        ] as (PlaceLabel & { sub: ChurchWord })[]),
  ];
  const scenePlaces: PlaceLabel[] =
    week > 0
      ? [
          ...places,
          { key: "wreath", label: t("wreath"), hint: t("adventAbout") },
        ]
      : places;
  // An Orthodox church has its own entrance: a white church with a golden dome.
  // Russian Orthodox members get the drawn Orthodox church; Protestants the
  // same doorway as everyone else, with modern doors.
  const EntranceView = eastern
    ? OrthodoxEntrance
    : isProtestant(profile)
      ? ProtestantEntrance
      : ChurchEntrance;
  const open = (place: ChurchPlace, point?: { x: number; y: number }) => {
    if (place === "wreath") return setAboutAdvent((v) => !v);
    const go = () => router.push(ROUTES[place] as never);
    if (isRoomPlace(place)) enter(place, go, point);
    else go();
  };
  const requestPrayer = () => {
    setInvitation(false);
    enter("altar", () =>
      router.push({
        pathname: "/prayers",
        params: { compose: "1" },
      }),
    );
  };
  // Short names under the round icons.
  const toggleSound = () => {
    const next = !(soundOn ?? false);
    setSoundOn(next);
    void saveSoundOn(next);
  };

  return (
    <View style={s.page}>
      <BlurTargetView ref={blurTarget} style={StyleSheet.absoluteFill}>
        {!sceneFailed && (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              walkTo && {
                transformOrigin: [walkTo.x, walkTo.y, 0],
                transform: [
                  {
                    translateX: walk.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, walkTo.dx],
                    }),
                  },
                  {
                    translateY: walk.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, walkTo.dy],
                    }),
                  },
                  {
                    scale: walk.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, walkTo.zoom],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={StyleSheet.absoluteFill} {...lightTouch.panHandlers}>
            <LivingChurchScene
              art={churchArt}
              places={scenePlaces}
              night={night}
              light={ownLight}
              accessibilityLabel={t("church")}
              // Paused during the walk into a place, so the animation and
              // the next screen never compete for the phone.
              paused={entrance || aboutAdvent || !focused || !!walkTo}
              deferAnimation={entrance}
              tour={touring}
              allowPlaceNavigation={!firstTour}
              bottomInset={tabHeight}
              onTourDone={endTour}
              onTourPlace={setTourPlace}
              onPlace={(place, point) => {
                if (lightTouch.justSlid()) return;
                if (touring) {
                  setTour(false);
                  setHasExplored(true);
                }
                open(place, point);
              }}
              onFailure={() => setSceneFailed(true)}
            />
            </View>
          </Animated.View>
        )}
      </BlurTargetView>
      <Animated.View
        // Hidden controls cannot be tapped while walking into a place.
        pointerEvents={walkTo ? "none" : "box-none"}
        style={[s.homeLayout, { opacity: chrome, paddingBottom: tabHeight + 18 }]}
      >
        {/* Tapping outside the welcome card first closes it. This layer sits under
          the header, so the avatar and the church controls answer the first
          tap even while the card is showing. */}
        {invitation && !entrance && (
          <View style={StyleSheet.absoluteFill} {...lightTouch.panHandlers}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("dismissWelcome")}
              onPress={() => {
                if (!lightTouch.justSlid()) dismissInvitation();
              }}
              style={StyleSheet.absoluteFill}
            />
          </View>
        )}
        {/* A soft fade behind the name and date so they stay readable over
          the lighter rooms; it has no edge of its own. */}
        <View
          pointerEvents="none"
          style={[s.headerFade, { height: insets.top + 170 }]}
        />
        <View
          pointerEvents={firstTour ? "none" : "box-none"}
          accessibilityElementsHidden={firstTour}
          importantForAccessibility={firstTour ? "no-hide-descendants" : "auto"}
          style={[
            s.header,
            compactChrome && s.compactHeader,
            { paddingTop: insets.top + (compactChrome ? 12 : 16) },
          ]}
        >
          <View style={s.brandRow}>
            <BrandMark size={42} />
            <OneLine text="GRACE & GATHER" style={s.brand} size={12} spacing={2.2} smallest={8} hideIfCramped />
            <NotificationBell elevated onPeoplePress={(open) => { dismissInvitation(); open(); }} onPress={() => { dismissInvitation(); router.push("/notifications"); }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr("Account and settings")}
              onPress={() => {
                dismissInvitation();
                setAccountOpen(true);
              }}
              style={s.profile}
            >
              <MemberAvatar />
            </Pressable>
          </View>
          <View style={s.dateRow}>
            <Text style={s.date}>
              {now.toLocaleDateString(profile.language, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </Text>
            <Text style={s.date}>
              {now.toLocaleTimeString(profile.language, {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          </View>
          <View style={s.tools}>
            {toolsOpen && !touring && (
              <>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: night }}
                  accessibilityLabel={t("evening")}
                  onPress={() => {
                    changeMine({ light: null });
                    void saveProfile({
                      ...profile,
                      churchLighting: night ? "day" : "night",
                    }).catch(() => {});
                  }}
                  style={s.tool}
                >
                  <Ionicons
                    name={night ? "moon" : "sunny-outline"}
                    size={19}
                    color="#FFF8E9"
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: !!soundOn }}
                  accessibilityLabel={soundOn ? t("soundOn") : t("soundOff")}
                  onPress={toggleSound}
                  style={s.tool}
                >
                  <Ionicons
                    name={
                      soundOn ? "volume-medium-outline" : "volume-mute-outline"
                    }
                    size={19}
                    color="#FFF8E9"
                  />
                </Pressable>
                {!sceneFailed && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("showPlaces")}
                    onPress={() => {
                      dismissInvitation();
                      setTour(true);
                    }}
                    style={s.tool}
                  >
                    <Ionicons
                      name="help-circle-outline"
                      size={20}
                      color="#FFF8E9"
                    />
                  </Pressable>
                )}
              </>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("churchControls")}
              accessibilityState={{ expanded: toolsOpen }}
              onPress={() => setToolsOpen(!toolsOpen)}
              style={s.tool}
            >
              <Ionicons
                name={toolsOpen ? "close" : "ellipsis-horizontal"}
                size={20}
                color="#FFF8E9"
              />
            </Pressable>
          </View>
          {presenceVisible && focused && !entrance && present !== null && present >= 1 && (
            <Animated.View
              pointerEvents="none"
              style={[s.presence, { opacity: presenceOpacity }]}
            >
              <Text style={s.presenceText}>
                {present === 1
                  ? t("presentAlone")
                  : t("present").replace("{n}", String(present))}
              </Text>
            </Animated.View>
          )}
          {/* Something new (a message, a prayer, a reply): tap to open it,
              or let it fade; it stays in Notifications either way. */}
          <HomeNotice visible={focused && !entrance && !touring} />
        </View>
        {sceneFailed && (
          <ScrollView
            style={[
              s.fallback,
              { top: insets.top + 180, bottom: tabHeight + 200 },
            ]}
            contentContainerStyle={{ gap: 12 }}
          >
            {places.map((place) => (
              <Button
                key={place.key}
                title={place.label}
                onPress={() => open(place.key)}
              />
            ))}
          </ScrollView>
        )}
        <View
          pointerEvents="box-none"
          style={s.promptArea}
        >
          {invitation && !entrance && focused && (
            <Animated.View style={[s.glass, { opacity: invitationOpacity }]}>
              <BlurView
                blurTarget={blurTarget}
                blurMethod="dimezisBlurViewSdk31Plus"
                intensity={55}
                tint="dark"
                style={StyleSheet.absoluteFill}
              />
              <ScrollView contentContainerStyle={[s.promptContent, compactChrome && s.compactPromptContent]}>
                <StepCheckIn
                  onWrite={journal}
                  styles={{
                    grabHandle: s.grabHandle,
                    title: s.promptTitle,
                    primary: s.cta,
                    primaryText: s.ctaText,
                    secondary: s.prayerAction,
                    secondaryText: s.invitationText,
                  }}
                >
                  <View accessibilityElementsHidden importantForAccessibility="no" style={s.grabHandle} />
                  {editingCard ? (
                    <HomeCardEditor
                      value={mine}
                      language={profile.language}
                      allowed={iconRow ? ["pray", "candle", "stories", "unburden", "bible", "gather"] : ["pray", "stories", "bible", "gather"]}
                      onChange={changeMine}
                      onDone={() => setEditingCard(false)}
                    />
                  ) : (
                  <>
                  {mine.seasonLine && <HomeToday onOpen={() => setInvitation(false)} />}
                  {/* EXPLORATION: press and hold the question to arrange the card. */}
                  <Pressable onLongPress={() => setEditingCard(true)} delayLongPress={350}
                    accessibilityHint={holdHint(profile.language)}>
                    <Text accessibilityRole="header" style={s.promptTitle}>
                      {tr("What would you like to tell God today?")}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={journal}
                    style={s.cta}
                  >
                    <View style={s.invitationAction}>
                      <View style={s.actionIcon}><MaterialCommunityIcons name="hands-pray" size={20} color="#613F1F" /></View>
                      <Text style={s.ctaText}>{tr("Talk to God")}</Text>
                    </View>
                  </Pressable>
                  {/* With candles, the small things of the church sit in one row
                      of round icons. Without them (most Protestant churches),
                      a single icon would look odd, so the prayer request
                      stays one line of text. */}
                  <HomeShortcuts
                    shortcuts={mine.shortcuts.filter((key) => iconRow || (key !== "candle" && key !== "unburden"))}
                    language={profile.language}
                    onOpen={(key) => {
                      if (key === "pray") return eastern ? (setInvitation(false), open("pray")) : requestPrayer();
                      setInvitation(false);
                      if (key === "candle") return open("candles");
                      if (key === "stories") return router.push("/testimonies");
                      if (key === "unburden") return router.navigate("/(tabs)/confession");
                      if (key === "bible") return router.navigate("/(tabs)/bible");
                      router.navigate("/(tabs)/gatherings");
                    }}
                  />
                  {mine.exploreLine && !hasExplored && !sceneFailed && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => startTour(false)}
                      style={s.exploreLink}
                    >
                      <View style={s.invitationAction}>
                        <Text style={s.exploreText}>{t("exploreChurch")}</Text>
                        <Ionicons name="arrow-forward" size={16} color="#E6CE99" />
                      </View>
                    </Pressable>
                  )}
                  <Pressable accessibilityRole="button" onPress={() => setEditingCard(true)} style={{ minHeight: 28, justifyContent: "center" }}>
                    <Text style={{ fontSize: 11.5, color: "#E6CE99B0", textAlign: "center" }}>{holdHint(profile.language)}</Text>
                  </Pressable>
                  </>
                  )}
                </StepCheckIn>
              </ScrollView>
            </Animated.View>
          )}
          {touring && (
            <View style={s.tourCaption}>
              {tourPlace && (
                <Pressable
                  accessibilityRole={firstTour ? undefined : "button"}
                  disabled={firstTour}
                  onPress={() => {
                    endTour();
                    open(tourPlace);
                  }}
                >
                  <Text style={s.tourTitle}>
                    {scenePlaces.find((p) => p.key === tourPlace)?.label}
                  </Text>
                  <Text style={s.tourHint}>
                    {scenePlaces.find((p) => p.key === tourPlace)?.hint}
                  </Text>
                </Pressable>
              )}
              {!firstTour && <Pressable
                accessibilityRole="button"
                onPress={endTour}
                style={s.stay}
              >
                <Text style={s.stayText}>{t("finishExploring")}</Text>
              </Pressable>}
            </View>
          )}
          {dismissed && !invitation && !entrance && !touring && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr("Talk to God")}
              onPress={() => setInvitation(true)}
              style={s.reopen}
            >
              <Text style={s.stayText}>{tr("Talk to God")}</Text>
            </Pressable>
          )}
        </View>
      </Animated.View>
      <Modal
        visible={accountOpen}
        transparent
        animationType={reduced ? "none" : "fade"}
        onRequestClose={() => setAccountOpen(false)}
      >
        <View
          style={{
            flex: 1,
            paddingTop: insets.top + 68,
            paddingBottom: insets.bottom + 20,
            paddingHorizontal: 20,
            alignItems: "flex-end",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr("Close")}
            onPress={() => setAccountOpen(false)}
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#00000035",
            }}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 360,
              maxHeight: "100%",
              backgroundColor: colors.paper,
              borderRadius: 20,
              overflow: "hidden",
            }}
          >
            <ScrollView contentContainerStyle={{ padding: 12 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingLeft: 12,
                  paddingBottom: 10,
                  gap: 12,
                }}
              >
                <MemberAvatar />
                <Text
                  numberOfLines={2}
                  style={{
                    flex: 1,
                    color: colors.ink,
                    fontSize: 20,
                    fontFamily: serif,
                  }}
                >
                  {profile.name?.trim() || tr("Your space")}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={tr("Close")}
                  onPress={() => setAccountOpen(false)}
                  style={{
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="close" size={22} color={colors.ink} />
                </Pressable>
              </View>
              <AccountMenuContent onNavigate={() => setAccountOpen(false)} />
            </ScrollView>
          </View>
        </View>
      </Modal>
      <Modal
        visible={aboutAdvent}
        transparent
        animationType={reduced ? "none" : "fade"}
        onRequestClose={() => setAboutAdvent(false)}
      >
        <View
          style={[
            s.modal,
            { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 },
          ]}
        >
          <View style={s.detailCard}>
            <ScrollView contentContainerStyle={{ gap: 16, padding: 24 }}>
              <Button
                secondary
                title={tr("Close")}
                onPress={() => setAboutAdvent(false)}
              />
              <Text style={s.detailTitle}>
                {t("advent")} {week}
                {theme}
              </Text>
              <Body>{t("adventAbout")}</Body>
            </ScrollView>
          </View>
        </View>
      </Modal>
      {entrance && (
        <EntranceView
          language={profile.language}
          onEntered={() => {
            markEntered();
            setEntrance(false);
            track("church_entered");
          }}
        />
      )}
      {lightTouch.slider}
    </View>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#211B16" },
  headerFade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundImage:
      "linear-gradient(180deg, rgba(25,19,14,0.6) 0%, rgba(25,19,14,0.36) 60%, rgba(25,19,14,0) 100%)",
  },
  homeLayout: {
    ...StyleSheet.absoluteFill,
    justifyContent: "space-between",
    gap: 8,
  },
  header: {
    flexShrink: 0,
    paddingHorizontal: 20,
    gap: 14,
  },
  compactHeader: { gap: 7 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brand: {
    fontSize: 12,
    letterSpacing: 2.2,
    color: "#FFF8E9",
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  profile: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    flexWrap: "wrap",
  },
  date: {
    fontSize: 11,
    letterSpacing: 1,
    color: "#FFF8E9",
    textTransform: "uppercase",
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  tools: { flexDirection: "row", justifyContent: "flex-end", gap: 6 },
  tool: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(35,29,23,0.48)",
    borderWidth: 1,
    borderColor: "#FFFFFF35",
    alignItems: "center",
    justifyContent: "center",
  },
  presence: {
    alignSelf: "center",
    backgroundColor: "#302C28B8",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  presenceText: { fontSize: 12, color: "#FFF8E9", textAlign: "center" },
  tourCaption: {
    width: "100%",
    maxWidth: 420,
    padding: 20,
    borderRadius: 20,
    backgroundColor: "rgba(48,36,29,0.76)",
    gap: 8,
  },
  tourTitle: {
    fontFamily: serif,
    fontSize: 24,
    color: "#FFFCF3",
    textAlign: "center",
  },
  tourHint: {
    fontSize: 15,
    lineHeight: 22,
    color: "#FFFCF3",
    textAlign: "center",
    marginTop: 8,
  },
  promptArea: {
    flexShrink: 1,
    minHeight: 0,
    marginHorizontal: 28,
    alignItems: "center",
  },
  glass: {
    flexShrink: 1,
    width: "100%",
    maxWidth: 360,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#E8BD8588",
    backgroundColor: "rgba(50,27,18,0.65)",
    overflow: "hidden",
  },
  promptContent: { paddingHorizontal: 20, paddingVertical: 12, gap: 10 },
  compactPromptContent: { paddingVertical: 8, gap: 6 },
  grabHandle: { alignSelf: "center", width: 34, height: 4, borderRadius: 3, backgroundColor: "#DFC2A27A", marginBottom: 2 },
  promptTitle: {
    fontFamily: serif,
    fontSize: 26,
    lineHeight: 32,
    color: "#FFFCF3",
    textAlign: "center",
  },
  cta: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "#F8D6A1",
    borderRadius: 24,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  invitationAction: { maxWidth: "100%", alignSelf: "center", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  actionIcon: { width: 24, alignItems: "center", justifyContent: "center" },
  ctaText: { flexShrink: 1, fontSize: 16, fontWeight: "600", color: "#543515" },
  invitationText: { flexShrink: 1, fontSize: 14, color: "#FFF8E9", textShadowColor: "#211B16", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  prayerAction: { minHeight: 42, flexDirection: "row", gap: 8, justifyContent: "center", alignItems: "center" },
  rooms: { flexDirection: "row", justifyContent: "center", gap: 28, paddingTop: 12, marginTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderColor: "#FFF8E933" },
  room: { alignItems: "center", gap: 6, minWidth: 64, minHeight: 44 },
  roomCircle: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#C9A45C99", backgroundColor: "#1B161240", alignItems: "center", justifyContent: "center" },
  roomText: { fontSize: 13, color: "#FFF8E9", textShadowColor: "#211B16", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  stay: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  stayText: {
    fontSize: 14,
    color: "#FFF8E9",
    textAlign: "center",
    textShadowColor: "#211B16",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  exploreLink: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,248,233,0.18)",
  },
  exploreText: { flexShrink: 1, fontSize: 14, color: "#E6CE99" },
  reopen: {
    minHeight: 44,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(48,44,40,0.45)",
  },
  fallback: { position: "absolute", left: 20, right: 20 },
  modal: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
    backgroundColor: "#0008",
  },
  detailCard: {
    maxHeight: "90%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    backgroundColor: colors.paper,
    borderRadius: 24,
  },
  detailTitle: { fontFamily: serif, fontSize: 24, color: colors.ink },
});
