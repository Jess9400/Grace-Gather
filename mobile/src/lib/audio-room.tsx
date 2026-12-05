import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  ReactNode,
} from "react";
import { Room, RoomEvent, ConnectionState, Participant } from "livekit-client";
import * as platform from "./audio/platform";
import { audioCommand, gathering } from "./gatherings";
import { Localized } from "./content";
import { backend } from "./backend";
import { track } from "./analytics";
interface Access {
  token: string;
  url: string;
  endsAt: string;
  host: boolean;
  hostId: string;
  canSpeak: boolean;
  title: Localized;
  // Missing from servers without the setting: everyone may speak there.
  speakMode?: "everyone" | "invited";
}
interface Session {
  id: string;
  invite?: string;
  speaker?: string;
  access: Access;
  room: Room;
}
interface AudioContext {
  session: Session | null;
  participants: Participant[];
  connection: string;
  notice: string;
  hands: string[];
  /** Guest speakers: they may switch their microphone on whenever they like. */
  guests: string[];
  /** Who may switch on their microphone: everyone, or only people the host allows. */
  speakMode: "everyone" | "invited";
  raised: boolean;
  muted: boolean;
  canSpeak: boolean;
  busy: boolean;
  playbackBlocked: boolean;
  /** `mic`: switch the microphone on once connected (the host starting their gathering). */
  join: (
    id: string,
    invite?: string,
    speaker?: string,
    options?: { mic?: boolean },
  ) => Promise<void>;
  leave: () => Promise<void>;
  mic: () => Promise<void>;
  hand: () => Promise<void>;
  command: (
    action: string,
    participant?: string,
    enabled?: boolean,
  ) => Promise<void>;
  startPlayback: () => Promise<void>;
  outputs: () => Promise<{ id: string; label: string }[]>;
  output: (id: string) => Promise<void>;
}
const Context = createContext<AudioContext | null>(null);
export function AudioRoomProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [connection, setConnection] = useState("disconnected"),
    [notice, setNotice] = useState(""),
    [hands, setHands] = useState<string[]>([]),
    [guests, setGuests] = useState<string[]>([]),
    [speakMode, setSpeakMode] = useState<"everyone" | "invited">("everyone"),
    [raised, setRaised] = useState(false),
    [busy, setBusy] = useState(false),
    [, refresh] = useState(0);
  const current = useRef<Session | null>(null),
    cleanup = useRef(() => {}),
    generation = useRef(0);
  async function leave() {
    const old = current.current;
    generation.current++;
    current.current = null;
    setSession(null);
    setConnection("disconnected");
    setRaised(false);
    setHands([]);
    setGuests([]);
    cleanup.current();
    cleanup.current = () => {};
    if (old) {
      try {
        await old.room.disconnect(true);
      } finally {
        await platform.stopAudio();
      }
    }
    if (old) void gathering("leave", { id: old.id }).catch(() => {});
  }
  async function join(
    id: string,
    invite?: string,
    speaker?: string,
    options: { mic?: boolean } = {},
  ) {
    if (busy) return;
    if (
      current.current?.id === id &&
      current.current.room.state !== ConnectionState.Disconnected
    )
      return;
    setBusy(true);
    setNotice("");
    await leave();
    const version = ++generation.current;
    setConnection("connecting");
    let room: Room | undefined;
    let audioStarted = false;
    try {
      const access: Access = await audioCommand("join", {
        gatheringId: id,
        invite,
        speaker,
      });
      if (version !== generation.current) return;
      setSpeakMode(access.speakMode === "invited" ? "invited" : "everyone");
      await platform.startAudio();
      audioStarted = true;
      if (version !== generation.current) {
        await platform.stopAudio();
        return;
      }
      room = new Room({
        adaptiveStream: false,
        dynacast: false,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      const s = { id, invite, speaker, access, room };
      current.current = s;
      setSession(s);
      const detach = platform.attachAudio(room);
      const update = () => refresh((v) => v + 1);
      const state = (state: ConnectionState) => {
        setConnection(state);
        update();
      };
      const disconnected = () => {
        setConnection("disconnected");
        setNotice("roomDisconnected");
        void platform.stopAudio();
      };
      room
        .on(RoomEvent.ConnectionStateChanged, state)
        .on(RoomEvent.ParticipantConnected, update)
        .on(RoomEvent.ParticipantDisconnected, update)
        .on(RoomEvent.ActiveSpeakersChanged, update)
        .on(RoomEvent.TrackMuted, update)
        .on(RoomEvent.TrackUnmuted, update)
        .on(RoomEvent.ParticipantPermissionsChanged, (_previous, participant) => {
          // Allowed to speak: the request is answered, so the hand goes down.
          if (participant === room?.localParticipant && participant.permissions?.canPublish)
            setRaised(false);
          update();
        })
        .on(RoomEvent.LocalTrackPublished, update)
        .on(RoomEvent.LocalTrackUnpublished, update)
        .on(RoomEvent.AudioPlaybackStatusChanged, update)
        .on(RoomEvent.Disconnected, disconnected);
      cleanup.current = () => {
        detach();
        room?.removeAllListeners();
      };
      await room.connect(access.url, access.token, { autoSubscribe: true });
      track("gathering_joined", { host: access.host, speaker: access.canSpeak, guest: !!speaker });
      if (version !== generation.current) {
        await room.disconnect(true);
        return;
      }
      setConnection(room.state);
      update();
      // Keep attendance separate from the reservation. History failures must
      // never interrupt the audio room.
      const recordAttendance = async (retries: number) => {
        if (current.current !== s || s.room.state !== ConnectionState.Connected) return;
        try {
          await audioCommand("attendance", { gatheringId: id });
        } catch {
          if (retries > 0) setTimeout(() => void recordAttendance(retries - 1), 1000);
        }
      };
      void recordAttendance(2);
      // The host starts their own gathering speaking. If the microphone is
      // refused they stay in the room and can switch it on later.
      if (options.mic && access.canSpeak) {
        try {
          if (await platform.allowMicrophone())
            await room.localParticipant.setMicrophoneEnabled(true);
          else setNotice("micDenied");
        } catch (e) {
          setNotice(
            (e as Error).name === "NotAllowedError" ? "micDenied" : "micError",
          );
        }
        if (version === generation.current) update();
      }
    } catch (e) {
      if (version === generation.current) {
        await room?.disconnect(true);
        cleanup.current();
        current.current = null;
        setSession(null);
        setConnection("disconnected");
        if (audioStarted) await platform.stopAudio().catch(() => {});
        setNotice(e instanceof Error ? e.message : "audioUnavailable");
      }
    } finally {
      setBusy(false);
    }
  }
  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  });
  useEffect(() => {
    const s = backend?.auth.onAuthStateChange((_event, auth) => {
      if (!auth) setTimeout(() => void leaveRef.current(), 0);
    });
    return () => {
      s?.data.subscription.unsubscribe();
      void leaveRef.current();
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    let active = true;
    const poll = async () => {
      try {
        const data = await audioCommand("state", { gatheringId: session.id });
        if (active) {
          setHands(data.hands ?? []);
          if (typeof data.raised === "boolean") setRaised(data.raised);
          if (Array.isArray(data.guests)) setGuests(data.guests);
          if (data.speakMode === "invited" || data.speakMode === "everyone")
            setSpeakMode(data.speakMode);
        }
      } catch (e) {
        if (active && (e as Error).message === "ended") {
          await leaveRef.current();
          setNotice("ended");
        }
      }
    };
    const poller = setInterval(() => void poll(), 10000);
    void poll();
    const end = setTimeout(
      () => {
        void leaveRef.current();
        setNotice("ended");
      },
      Math.max(0, Date.parse(session.access.endsAt) - Date.now()),
    );
    return () => {
      active = false;
      clearInterval(poller);
      clearTimeout(end);
    };
  }, [session]);
  async function mic() {
    const room = current.current?.room;
    if (!room || busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (
        !room.localParticipant.isMicrophoneEnabled &&
        !(await platform.allowMicrophone())
      ) {
        setNotice("micDenied");
        return;
      }
      await room.localParticipant.setMicrophoneEnabled(
        !room.localParticipant.isMicrophoneEnabled,
      );
      refresh((v) => v + 1);
    } catch (e) {
      setNotice(
        (e as Error).name === "NotAllowedError" ? "micDenied" : "micError",
      );
    } finally {
      setBusy(false);
    }
  }
  async function hand() {
    if (!current.current || !backend) return;
    const r = await backend.rpc("raise_hand", {
      p_gathering: current.current.id,
      p_raised: !raised,
    });
    if (r.error) setNotice("handError");
    else setRaised((v) => !v);
  }
  async function command(
    action: string,
    participant?: string,
    enabled?: boolean,
  ) {
    if (!current.current) return;
    setBusy(true);
    try {
      const result = await audioCommand(action, {
        gatheringId: current.current.id,
        participant,
        enabled,
      });
      if (action === "speak_mode")
        setSpeakMode(result?.speakMode === "invited" ? "invited" : "everyone");
      if (action === "mute_all") {
        // Older servers only muted; newer ones also return people to listening.
        setNotice(result?.listeners ? "mutedToListeners" : "mutedEveryone");
        if (result?.listeners) setHands([]);
        if (result?.speakMode === "invited") setSpeakMode("invited");
      }
      if (action === "guest")
        setGuests((list) =>
          enabled
            ? [...new Set([...list, participant!])]
            : list.filter((g) => g !== participant),
        );
      if (action === "speaker" && !enabled)
        setGuests((list) => list.filter((g) => g !== participant));
      if (action === "speaker" && enabled)
        setHands((list) => list.filter((h) => h !== participant));
      if (action === "close") {
        await leave();
        setNotice("ended");
      }
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const room = session?.room;
  const participants =
    room && connection !== "disconnected"
      ? [room.localParticipant, ...room.remoteParticipants.values()]
      : [];
  return (
    <Context.Provider
      value={{
        session,
        participants,
        connection,
        notice,
        hands,
        guests,
        speakMode,
        raised,
        busy,
        muted: !room?.localParticipant.isMicrophoneEnabled,
        canSpeak: !!room?.localParticipant.permissions?.canPublish,
        playbackBlocked: !!room && !room.canPlaybackAudio,
        join,
        leave,
        mic,
        hand,
        command,
        startPlayback: async () => {
          try {
            await room?.startAudio();
            refresh((v) => v + 1);
          } catch {
            setNotice("audioUnavailable");
          }
        },
        outputs: platform.outputs,
        output: async (id) => {
          try {
            if (room) await platform.selectOutput(room, id);
          } catch {
            setNotice("outputError");
          }
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAudioRoom() {
  const value = useContext(Context);
  if (!value) throw Error("AudioRoomProvider missing");
  return value;
}
