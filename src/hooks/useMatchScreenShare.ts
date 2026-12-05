import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  MATCH_STREAMS_COLLECTION,
  OperationType,
} from '../firebase/client';
import {
  ALL_MATCH_KEYS,
  buildDisplayMediaConstraints,
  createSafeSignalId,
  DEFAULT_ICE_SERVERS,
  MAX_ICE_CANDIDATES,
  normalizeMatchStream,
  sanitizeIceCandidates,
  sanitizePreviewImage,
  shouldAutoConnectViewer,
  STREAM_QUALITY_PRESETS,
  type MatchStreamState,
  type StreamQualityKey,
  type ViewerConnStatus,
} from '../utils/streamSignaling';

interface HostSession {
  matchKey: string;
  sessionId: string;
  qualityLabel: string;
  maxBitrate: number;
  maxFramerate: number;
  stream: MediaStream;
  peers: Map<
    string,
    {
      pc: RTCPeerConnection;
      remoteSet: boolean;
      remoteApplied: boolean;
      latestViewerCandidates: string[];
      addedViewerCandidates: Set<string>;
      hostCandidates: string[];
    }
  >;
  unsubPeers: () => void;
  previewTimer: number | null;
  videoEl: HTMLVideoElement | null;
}

export interface StartShareOptions {
  quality: StreamQualityKey;
  shareAudio: boolean;
}

export type StartShareResult = { ok: true } | { ok: false; error: string };

interface UseMatchScreenShareOptions {
  isAdmin: boolean;
  user: User | null;
  onToast: (msg: string) => void;
}

function captureVideoFrameAsDataUrl(video: HTMLVideoElement): string {
  if (!video.videoWidth || !video.videoHeight) return '';
  const attempts: Array<{ width: number; quality: number }> = [
    { width: 640, quality: 0.72 },
    { width: 480, quality: 0.62 },
  ];
  for (const attempt of attempts) {
    const targetW = attempt.width;
    const targetH = Math.max(160, Math.round((video.videoHeight / video.videoWidth) * targetW));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(video, 0, 0, targetW, targetH);
    const clean = sanitizePreviewImage(canvas.toDataURL('image/jpeg', attempt.quality));
    if (clean) return clean;
  }
  return '';
}

async function applyDiscordVideoEncoding(
  pc: RTCPeerConnection,
  maxBitrate: number,
  maxFramerate: number
): Promise<void> {
  const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
  if (!videoSender) return;
  try {
    const params = videoSender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = maxBitrate;
    params.encodings[0].maxFramerate = maxFramerate;
    params.degradationPreference = 'maintain-framerate';
    await videoSender.setParameters(params);
  } catch {
    // Fallback to browser default parameters if unsupported by browser
  }
}

interface ViewerSession {
  matchKey: string;
  sessionId: string;
  dispose: () => void;
}

export function useMatchScreenShare({ isAdmin, user, onToast }: UseMatchScreenShareOptions) {
  const [streams, setStreams] = useState<Record<string, MatchStreamState>>({});
  const [localStreams, setLocalStreams] = useState<Record<string, MediaStream>>({});
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [viewerConnStatus, setViewerConnStatus] = useState<Record<string, ViewerConnStatus>>({});
  const [viewerCounts, setViewerCounts] = useState<Record<string, number>>({});
  const sessionsRef = useRef<Map<string, HostSession>>(new Map());
  const viewerSessionsRef = useRef<Map<string, ViewerSession>>(new Map());

  // Subscribe to all 14 match stream docs (single-doc get listeners, zero blanket list)
  useEffect(() => {
    const unsubs = ALL_MATCH_KEYS.map((matchKey) => {
      const ref = doc(db, MATCH_STREAMS_COLLECTION, matchKey);
      return onSnapshot(
        ref,
        (snap) => {
          setStreams((prev) => ({
            ...prev,
            [matchKey]: snap.exists()
              ? normalizeMatchStream(matchKey, snap.data())
              : normalizeMatchStream(matchKey, null),
          }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, `${MATCH_STREAMS_COLLECTION}/${matchKey}`);
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  const stopScreenShare = useCallback(
    async (matchKey: string, silent = false) => {
      const session = sessionsRef.current.get(matchKey);
      if (session) {
        if (session.previewTimer !== null) {
          window.clearInterval(session.previewTimer);
        }
        session.unsubPeers();
        for (const peer of session.peers.values()) {
          try {
            peer.pc.close();
          } catch {
            // ignore close error
          }
        }
        session.peers.clear();
        session.stream.getTracks().forEach((track) => {
          try {
            track.onended = null;
            track.stop();
          } catch {
            // ignore track stop error
          }
        });
        if (session.videoEl) {
          session.videoEl.srcObject = null;
        }
        sessionsRef.current.delete(matchKey);
      }

      setLocalStreams((prev) => {
        if (!(matchKey in prev)) return prev;
        const next = { ...prev };
        delete next[matchKey];
        return next;
      });
      setViewerCounts((prev) => ({ ...prev, [matchKey]: 0 }));

      const currentUid = user?.uid;
      if (currentUid && isAdmin) {
        try {
          await setDoc(doc(db, MATCH_STREAMS_COLLECTION, matchKey), {
            matchKey,
            sessionId: '',
            isLive: false,
            previewImage: '',
            qualityLabel: STREAM_QUALITY_PRESETS['1080p60'].label,
            hostUid: currentUid,
            startedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (!silent) onToast('Bagikan layar dihentikan.');
        } catch {
          // ignore cleanup failure if already logged out
        }
      }
    },
    [isAdmin, onToast, user?.uid]
  );

  const stopAllScreenShares = useCallback(async () => {
    const activeKeys = Array.from(sessionsRef.current.keys());
    await Promise.all(activeKeys.map((key) => stopScreenShare(key, true)));
  }, [stopScreenShare]);

  useEffect(() => {
    if (!isAdmin && sessionsRef.current.size > 0) {
      void stopAllScreenShares();
    }
  }, [isAdmin, stopAllScreenShares]);

  // Auto-connect WebRTC viewer peer for any live match so live video plays directly in card preview + modal
  useEffect(() => {
    for (const [matchKey, existing] of Array.from(viewerSessionsRef.current.entries())) {
      const st = streams[matchKey];
      const isHost = Boolean(localStreams[matchKey]);
      if (!shouldAutoConnectViewer(st, isHost) || existing.sessionId !== st?.sessionId) {
        existing.dispose();
        viewerSessionsRef.current.delete(matchKey);
      }
    }

    for (const matchKey of ALL_MATCH_KEYS) {
      const st = streams[matchKey];
      const isHost = Boolean(localStreams[matchKey]);
      if (!shouldAutoConnectViewer(st, isHost)) {
        continue;
      }
      if (viewerSessionsRef.current.has(matchKey)) {
        continue;
      }

      const sessionId = st.sessionId;
      const viewerId = createSafeSignalId('viewer');
      const peerDocRef = doc(db, MATCH_STREAMS_COLLECTION, matchKey, 'peers', viewerId);
      const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
      const viewerCandidates: string[] = [];
      let latestHostCandidates: string[] = [];
      const addedHostCandidates = new Set<string>();
      const incomingStream = new MediaStream();
      let remoteSet = false;
      let remoteApplied = false;
      let disposed = false;
      let iceFlushTimer: number | null = null;
      let unsubPeer = () => {};

      setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'connecting' }));

      const drainHostCandidates = async () => {
        if (!remoteApplied || disposed) return;
        for (const rawCand of latestHostCandidates) {
          if (!addedHostCandidates.has(rawCand)) {
            addedHostCandidates.add(rawCand);
            try {
              await pc.addIceCandidate(
                new RTCIceCandidate(JSON.parse(rawCand) as RTCIceCandidateInit)
              );
            } catch {
              // ignore malformed ICE
            }
          }
        }
      };

      pc.ontrack = (evt) => {
        if (disposed) return;
        evt.streams[0]?.getTracks().forEach((track) => {
          if (!incomingStream.getTracks().some((t) => t.id === track.id)) {
            incomingStream.addTrack(track);
          }
        });
        if (incomingStream.getTracks().length === 0 && evt.track) {
          incomingStream.addTrack(evt.track);
        }
        setRemoteStreams((prev) => ({ ...prev, [matchKey]: incomingStream }));
        if (
          pc.connectionState === 'connected' ||
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'connected' }));
        }
      };

      const syncConnectionHealth = () => {
        if (disposed) return;
        if (
          pc.connectionState === 'connected' ||
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'connected' }));
        } else if (pc.connectionState === 'failed' || pc.iceConnectionState === 'failed') {
          setRemoteStreams((prev) => {
            if (!(matchKey in prev)) return prev;
            const next = { ...prev };
            delete next[matchKey];
            return next;
          });
          setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'preview' }));
        } else if (pc.connectionState === 'disconnected') {
          setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'preview' }));
        }
      };

      pc.onconnectionstatechange = syncConnectionHealth;
      pc.oniceconnectionstatechange = syncConnectionHealth;

      const flushViewerCandidates = () => {
        if (iceFlushTimer !== null) return;
        iceFlushTimer = window.setTimeout(() => {
          iceFlushTimer = null;
          if (disposed || !remoteApplied) return;
          void updateDoc(peerDocRef, {
            viewerCandidates: viewerCandidates.slice(0, MAX_ICE_CANDIDATES),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }, 200);
      };

      pc.onicecandidate = (evt) => {
        if (!evt.candidate || disposed) return;
        const serialized = JSON.stringify(evt.candidate.toJSON());
        if (
          serialized.length <= 1200 &&
          viewerCandidates.length < MAX_ICE_CANDIDATES &&
          !viewerCandidates.includes(serialized)
        ) {
          viewerCandidates.push(serialized);
          flushViewerCandidates();
        }
      };

      const dispose = () => {
        if (disposed) return;
        disposed = true;
        if (iceFlushTimer !== null) window.clearTimeout(iceFlushTimer);
        unsubPeer();
        try {
          pc.close();
        } catch {
          // ignore close error
        }
        setRemoteStreams((prev) => {
          if (!(matchKey in prev)) return prev;
          const next = { ...prev };
          delete next[matchKey];
          return next;
        });
        setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'offline' }));
      };

      viewerSessionsRef.current.set(matchKey, { matchKey, sessionId, dispose });

      void (async () => {
        try {
          await setDoc(peerDocRef, {
            sessionId,
            status: 'waiting',
            offerSdp: '',
            answerSdp: '',
            hostCandidates: [],
            viewerCandidates: [],
            updatedAt: serverTimestamp(),
          });

          if (disposed) return;

          unsubPeer = onSnapshot(peerDocRef, (snap) => {
            if (disposed || !snap.exists()) return;
            const peerData = snap.data() as {
              sessionId?: string;
              offerSdp?: string;
              hostCandidates?: unknown;
            };
            if (peerData.sessionId !== sessionId) return;

            latestHostCandidates = sanitizeIceCandidates(peerData.hostCandidates);

            if (peerData.offerSdp && !remoteSet) {
              remoteSet = true;
              void (async () => {
                try {
                  const parsedOffer = JSON.parse(peerData.offerSdp!) as RTCSessionDescriptionInit;
                  await pc.setRemoteDescription(new RTCSessionDescription(parsedOffer));
                  const answer = await pc.createAnswer();
                  await pc.setLocalDescription(answer);
                  remoteApplied = true;
                  await updateDoc(peerDocRef, {
                    answerSdp: JSON.stringify(pc.localDescription),
                    viewerCandidates: viewerCandidates.slice(0, MAX_ICE_CANDIDATES),
                    status: 'connected',
                    updatedAt: serverTimestamp(),
                  });
                  await drainHostCandidates();
                } catch {
                  if (!disposed) {
                    setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'preview' }));
                  }
                }
              })();
            } else if (remoteApplied) {
              void drainHostCandidates();
            }
          });
        } catch {
          if (!disposed) {
            setViewerConnStatus((prev) => ({ ...prev, [matchKey]: 'preview' }));
          }
        }
      })();
    }
  }, [localStreams, streams]);

  useEffect(() => {
    const handleUnload = () => {
      for (const session of sessionsRef.current.values()) {
        session.stream.getTracks().forEach((t) => t.stop());
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      for (const session of sessionsRef.current.values()) {
        if (session.previewTimer !== null) window.clearInterval(session.previewTimer);
        session.unsubPeers();
        for (const p of session.peers.values()) p.pc.close();
        session.stream.getTracks().forEach((t) => t.stop());
      }
      sessionsRef.current.clear();
      for (const vs of viewerSessionsRef.current.values()) {
        vs.dispose();
      }
      viewerSessionsRef.current.clear();
    };
  }, []);

  const startScreenShare = useCallback(
    async (
      matchKey: string,
      options: StartShareOptions = { quality: '1080p60', shareAudio: true }
    ): Promise<StartShareResult> => {
      if (!isAdmin || !user) {
        const msg = 'Silakan login admin terlebih dahulu untuk membagikan layar.';
        onToast(msg);
        return { ok: false, error: msg };
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        const msg =
          'Browser atau perangkat ini tidak mendukung tangkapan layar. Buka lewat Chrome/Edge/Firefox di PC/Laptop.';
        onToast(msg);
        return { ok: false, error: msg };
      }

      const preset = STREAM_QUALITY_PRESETS[options.quality] || STREAM_QUALITY_PRESETS['1080p60'];
      const constraints = buildDisplayMediaConstraints(preset.key, options.shareAudio);

      let mediaStream: MediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getDisplayMedia(constraints);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
        if (rawMsg.includes('permissions policy') || rawMsg.includes('disallowed')) {
          const msg =
            'Browser memblokir tangkapan layar di mode preview sematan. Buka URL web langsung di tab browser baru (atau Vercel) untuk bagikan layar 1080p 60fps.';
          onToast(msg);
          return { ok: false, error: msg };
        }
        if (name === 'NotAllowedError' || name === 'AbortError') {
          const msg = 'Pemilihan layar dibatalkan atau izin belum diberikan.';
          onToast(msg);
          return { ok: false, error: msg };
        }
        const msg = 'Gagal memulai tangkapan layar. Pastikan izin screen capture aktif.';
        onToast(msg);
        return { ok: false, error: msg };
      }

      if (sessionsRef.current.has(matchKey)) {
        await stopScreenShare(matchKey, true);
      }

      const videoTrack = mediaStream.getVideoTracks()[0];
      if (videoTrack) {
        try {
          if ('contentHint' in videoTrack) {
            videoTrack.contentHint = 'motion';
          }
          await videoTrack.applyConstraints({
            width: { ideal: preset.width },
            height: { ideal: preset.height },
            frameRate: { ideal: preset.frameRate },
          });
        } catch {
          // ignore if OS/window locks native resolution
        }
      }

      const sessionId = createSafeSignalId('live');
      const streamDocRef = doc(db, MATCH_STREAMS_COLLECTION, matchKey);

      try {
        await setDoc(streamDocRef, {
          matchKey,
          sessionId,
          isLive: true,
          previewImage: '',
          qualityLabel: preset.label,
          hostUid: user.uid,
          startedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        mediaStream.getTracks().forEach((t) => t.stop());
        onToast('Gagal menyimpan status live ke server.');
        handleFirestoreError(error, OperationType.WRITE, `${MATCH_STREAMS_COLLECTION}/${matchKey}`);
      }

      const videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.srcObject = mediaStream;

      const session: HostSession = {
        matchKey,
        sessionId,
        qualityLabel: preset.label,
        maxBitrate: preset.maxBitrate,
        maxFramerate: preset.frameRate,
        stream: mediaStream,
        peers: new Map(),
        unsubPeers: () => {},
        previewTimer: null,
        videoEl,
      };
      sessionsRef.current.set(matchKey, session);
      setLocalStreams((prev) => ({ ...prev, [matchKey]: mediaStream }));

      const pushPreview = async () => {
        if (sessionsRef.current.get(matchKey)?.sessionId !== sessionId) return;
        const previewImage = captureVideoFrameAsDataUrl(videoEl);
        if (!previewImage) return;
        try {
          await setDoc(streamDocRef, {
            matchKey,
            sessionId,
            isLive: true,
            previewImage,
            qualityLabel: preset.label,
            hostUid: user.uid,
            startedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore transient thumbnail update error
        }
      };

      videoEl.onloadeddata = () => {
        void videoEl.play().catch(() => {});
        window.setTimeout(() => {
          void pushPreview();
        }, 200);
      };
      void videoEl.play().catch(() => {});

      session.previewTimer = window.setInterval(() => {
        void pushPreview();
      }, 1500);

      // Listen for viewers connecting via WebRTC
      const peersCol = collection(db, MATCH_STREAMS_COLLECTION, matchKey, 'peers');
      session.unsubPeers = onSnapshot(
        peersCol,
        (snapshot) => {
          let activeViewers = 0;
          for (const docSnap of snapshot.docs) {
            const peerData = docSnap.data() as {
              sessionId?: string;
              status?: string;
              answerSdp?: string;
              viewerCandidates?: unknown;
            };
            if (peerData.sessionId !== sessionId) continue;
            activeViewers += 1;

            const viewerId = docSnap.id;
            const peerDocRef = doc(db, MATCH_STREAMS_COLLECTION, matchKey, 'peers', viewerId);
            let entry = session.peers.get(viewerId);

            if (!entry && peerData.status === 'waiting') {
              const pc = new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
              entry = {
                pc,
                remoteSet: false,
                remoteApplied: false,
                latestViewerCandidates: [],
                addedViewerCandidates: new Set(),
                hostCandidates: [],
              };
              session.peers.set(viewerId, entry);

              mediaStream.getTracks().forEach((track) => {
                pc.addTrack(track, mediaStream);
              });

              let iceFlushTimer: number | null = null;
              const flushHostCandidates = () => {
                if (iceFlushTimer !== null) return;
                iceFlushTimer = window.setTimeout(() => {
                  iceFlushTimer = null;
                  if (!entry || sessionsRef.current.get(matchKey)?.sessionId !== sessionId) return;
                  void updateDoc(peerDocRef, {
                    hostCandidates: entry.hostCandidates.slice(0, MAX_ICE_CANDIDATES),
                    updatedAt: serverTimestamp(),
                  }).catch(() => {});
                }, 200);
              };

              pc.onicecandidate = (evt) => {
                if (!evt.candidate || !entry) return;
                const serialized = JSON.stringify(evt.candidate.toJSON());
                if (
                  serialized.length <= 1200 &&
                  entry.hostCandidates.length < MAX_ICE_CANDIDATES &&
                  !entry.hostCandidates.includes(serialized)
                ) {
                  entry.hostCandidates.push(serialized);
                  flushHostCandidates();
                }
              };

              pc.onconnectionstatechange = () => {
                if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
                  pc.close();
                  session.peers.delete(viewerId);
                }
              };

              void (async () => {
                try {
                  const offer = await pc.createOffer();
                  await pc.setLocalDescription(offer);
                  await applyDiscordVideoEncoding(pc, session.maxBitrate, session.maxFramerate);
                  await updateDoc(peerDocRef, {
                    offerSdp: JSON.stringify(pc.localDescription),
                    hostCandidates: entry.hostCandidates.slice(0, MAX_ICE_CANDIDATES),
                    status: 'offered',
                    updatedAt: serverTimestamp(),
                  });
                } catch {
                  pc.close();
                  session.peers.delete(viewerId);
                }
              })();
            }

            if (entry) {
              entry.latestViewerCandidates = sanitizeIceCandidates(peerData.viewerCandidates);

              const drainViewerCandidates = async () => {
                if (!entry || !entry.remoteApplied) return;
                for (const rawCand of entry.latestViewerCandidates) {
                  if (!entry.addedViewerCandidates.has(rawCand)) {
                    entry.addedViewerCandidates.add(rawCand);
                    try {
                      const parsedCand = JSON.parse(rawCand) as RTCIceCandidateInit;
                      await entry.pc.addIceCandidate(new RTCIceCandidate(parsedCand));
                    } catch {
                      // ignore malformed ICE
                    }
                  }
                }
              };

              if (peerData.answerSdp && !entry.remoteSet) {
                entry.remoteSet = true;
                try {
                  const parsedAnswer = JSON.parse(peerData.answerSdp) as RTCSessionDescriptionInit;
                  void entry.pc
                    .setRemoteDescription(new RTCSessionDescription(parsedAnswer))
                    .then(() => {
                      if (entry) entry.remoteApplied = true;
                    })
                    .then(() =>
                      applyDiscordVideoEncoding(entry!.pc, session.maxBitrate, session.maxFramerate)
                    )
                    .then(() => drainViewerCandidates())
                    .catch(() => {});
                } catch {
                  // ignore malformed answer SDP
                }
              } else if (entry.remoteApplied) {
                void drainViewerCandidates();
              }
            }
          }
          setViewerCounts((prev) => ({ ...prev, [matchKey]: activeViewers }));
        },
        () => {
          // ignore listener errors after stop
        }
      );

      if (videoTrack) {
        videoTrack.onended = () => {
          void stopScreenShare(matchKey);
        };
      }

      onToast(`Siaran ${preset.label} aktif! Penonton dapat melihat preview dan masuk menonton live.`);
      return { ok: true };
    },
    [isAdmin, onToast, stopScreenShare, user]
  );

  return {
    streams,
    localStreams,
    remoteStreams,
    viewerConnStatus,
    viewerCounts,
    startScreenShare,
    stopScreenShare,
    stopAllScreenShares,
  };
}
