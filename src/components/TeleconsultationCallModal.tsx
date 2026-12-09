import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Video,
  VideoOff,
  Wifi,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { cn } from '../lib/utils';
import { resolveIceServers } from '../lib/teleconsultation';
import { useLanguage } from '../contexts/LanguageContext';
import type { CallSessionDoc, CallSessionType, UserProfile } from '../types';
import ModalSheet from './ui/ModalSheet';

interface TeleconsultationCallModalProps {
  open: boolean;
  mode: 'outgoing' | 'incoming';
  callType: CallSessionType;
  chatId: string;
  currentUser: UserProfile;
  peer: {
    uid: string;
    name: string;
    role: string;
    avatar: string;
  };
  incomingCall?: CallSessionDoc | null;
  onClose: () => void;
  onFallbackToChat: (reason?: string) => void;
}

type UiConnectionState =
  | 'initializing'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'poor_network'
  | 'ended'
  | 'error';

export default function TeleconsultationCallModal({
  open,
  mode,
  callType,
  chatId,
  currentUser,
  peer,
  incomingCall,
  onClose,
  onFallbackToChat,
}: TeleconsultationCallModalProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [connState, setConnState] = useState<UiConnectionState>('initializing');
  const [errorMessage, setErrorMessage] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(callType === 'audio');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [durationSeconds, setDurationSeconds] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const callIdRef = useRef<string | null>(null);
  const unsubsRef = useRef<Array<() => void>>([]);
  const cleanedUpRef = useRef(false);

  const stopMediaAndPeer = useCallback(() => {
    unsubsRef.current.forEach((u) => {
      try {
        u();
      } catch {
        // ignore
      }
    });
    unsubsRef.current = [];

    if (pcRef.current) {
      try {
        pcRef.current.ontrack = null;
        pcRef.current.onicecandidate = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      localStreamRef.current = null;
    }

    remoteStreamRef.current = null;
  }, []);

  const endCallSession = useCallback(
    async (finalStatus: 'ended' | 'missed' = 'ended') => {
      const cid = callIdRef.current;
      callIdRef.current = null;
      stopMediaAndPeer();
      if (cid) {
        await updateDoc(doc(db, 'calls', cid), {
          status: finalStatus,
          endedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [stopMediaAndPeer],
  );

  // Duration timer once connected
  useEffect(() => {
    if (!open || connState !== 'connected') return;
    const timer = window.setInterval(() => {
      setDurationSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, connState]);

  // Main WebRTC setup effect
  useEffect(() => {
    if (!open) return;

    cleanedUpRef.current = false;
    setErrorMessage('');
    setIsMuted(false);
    setIsVideoOff(callType === 'audio');
    setHasRemoteVideo(false);
    setDurationSeconds(0);
    setConnState('initializing');

    let ringTimeout: number | null = null;

    const startSession = async () => {
      if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
        setConnState('error');
        setErrorMessage(
          isEn
            ? 'Your browser does not support WebRTC audio/video calls. You can continue via text chat.'
            : 'Browser Anda tidak mendukung panggilan WebRTC. Anda dapat melanjutkan konsultasi melalui chat teks.',
        );
        return;
      }

      // 1. Acquire local camera/microphone
      let localStream: MediaStream;
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: callType === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
        });
      } catch (mediaErr: any) {
        if (callType === 'video') {
          // Graceful fallback to audio-only if camera fails
          try {
            localStream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true },
              video: false,
            });
            setIsVideoOff(true);
          } catch {
            setConnState('error');
            setErrorMessage(
              isEn
                ? 'Microphone/camera access was denied. Please grant permissions or switch to text chat.'
                : 'Akses mikrofon/kamera ditolak atau tidak tersedia. Izinkan akses di browser atau lanjutkan lewat chat teks.',
            );
            return;
          }
        } else {
          setConnState('error');
          setErrorMessage(
            mediaErr?.name === 'NotAllowedError'
              ? isEn
                ? 'Microphone permission denied. Please allow microphone access or continue via text chat.'
                : 'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser atau lanjutkan lewat chat teks.'
              : isEn
                ? 'Unable to access microphone device.'
                : 'Perangkat mikrofon tidak dapat diakses.',
          );
          return;
        }
      }

      if (cleanedUpRef.current) {
        localStream.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = localStream;
      if (localVideoRef.current && callType === 'video') {
        localVideoRef.current.srcObject = localStream;
      }

      // 2. Create RTCPeerConnection
      const iceServers = resolveIceServers(
        (import.meta as any).env?.VITE_WEBRTC_ICE_SERVERS as string | undefined,
      );
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream);
      });

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remoteStream.addTrack(track);
          if (track.kind === 'video') {
            setHasRemoteVideo(true);
          }
        });
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === 'connected') {
          setConnState('connected');
        } else if (state === 'connecting') {
          setConnState('connecting');
        } else if (state === 'disconnected') {
          setConnState('poor_network');
        } else if (state === 'failed') {
          setConnState('error');
          setErrorMessage(
            isEn
              ? 'Connection lost due to network conditions. Switch to text chat to keep consulting.'
              : 'Koneksi terputus karena jaringan tidak stabil. Gunakan tombol fallback chat teks agar konsultasi tetap lancar.',
          );
        }
      };

      try {
        if (mode === 'outgoing') {
          const newCallId = `${chatId}_${Date.now()}`;
          callIdRef.current = newCallId;
          const callDocRef = doc(db, 'calls', newCallId);
          const callerCandidatesCol = collection(callDocRef, 'callerCandidates');
          const calleeCandidatesCol = collection(callDocRef, 'calleeCandidates');

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              void addDoc(callerCandidatesCol, event.candidate.toJSON()).catch(() => {});
            }
          };

          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          await setDoc(callDocRef, {
            chatId,
            callerId: currentUser.uid,
            callerName: currentUser.name || currentUser.email,
            calleeId: peer.uid,
            type: callType,
            status: 'ringing',
            offer: { type: offer.type, sdp: offer.sdp || '' },
            createdAt: serverTimestamp(),
          });

          setConnState('ringing');

          // Watch for answer or remote hangup
          const unsubCall = onSnapshot(callDocRef, async (snap) => {
            const data = snap.data() as CallSessionDoc | undefined;
            if (!data) return;
            if (data.answer && !pc.currentRemoteDescription) {
              setConnState('connecting');
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
              } catch {
                // ignore duplicate set
              }
            }
            if (data.status === 'declined' || data.status === 'ended' || data.status === 'missed') {
              setConnState('ended');
              setErrorMessage(
                data.status === 'declined'
                  ? isEn
                    ? `${peer.name} declined the call.`
                    : `${peer.name} menolak panggilan.`
                  : isEn
                    ? 'Call ended.'
                    : 'Panggilan telah berakhir.',
              );
              stopMediaAndPeer();
            }
          });
          unsubsRef.current.push(unsubCall);

          const unsubCalleeIce = onSnapshot(calleeCandidatesCol, (snap) => {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added') {
                const candidate = change.doc.data();
                void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
              }
            });
          });
          unsubsRef.current.push(unsubCalleeIce);

          // Auto-timeout ringing after 45s
          ringTimeout = window.setTimeout(() => {
            if (pcRef.current && !pcRef.current.currentRemoteDescription) {
              void endCallSession('missed');
              setConnState('ended');
              setErrorMessage(
                isEn
                  ? `${peer.name} did not answer. Leave a message in chat instead.`
                  : `${peer.name} belum menjawab panggilan. Anda dapat meninggalkan pesan di ruang chat.`,
              );
            }
          }, 45000);
        } else if (incomingCall?.id && incomingCall.offer) {
          callIdRef.current = incomingCall.id;
          const callDocRef = doc(db, 'calls', incomingCall.id);
          const callerCandidatesCol = collection(callDocRef, 'callerCandidates');
          const calleeCandidatesCol = collection(callDocRef, 'calleeCandidates');

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              void addDoc(calleeCandidatesCol, event.candidate.toJSON()).catch(() => {});
            }
          };

          setConnState('connecting');
          await pc.setRemoteDescription(new RTCSessionDescription(incomingCall.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          await updateDoc(callDocRef, {
            answer: { type: answer.type, sdp: answer.sdp || '' },
            status: 'active',
          });

          const unsubCallerIce = onSnapshot(callerCandidatesCol, (snap) => {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added') {
                const candidate = change.doc.data();
                void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
              }
            });
          });
          unsubsRef.current.push(unsubCallerIce);

          const unsubCall = onSnapshot(callDocRef, (snap) => {
            const data = snap.data() as CallSessionDoc | undefined;
            if (data && (data.status === 'ended' || data.status === 'missed')) {
              setConnState('ended');
              setErrorMessage(isEn ? 'Call ended by peer.' : 'Panggilan diakhiri oleh lawan bicara.');
              stopMediaAndPeer();
            }
          });
          unsubsRef.current.push(unsubCall);
        }
      } catch (err) {
        console.error('WebRTC signaling error:', err);
        setConnState('error');
        setErrorMessage(
          isEn
            ? 'Failed to initialize teleconsultation signaling. You can continue via text chat.'
            : 'Gagal memulai sinyal telekonsultasi. Silakan lanjutkan melalui chat teks.',
        );
        stopMediaAndPeer();
      }
    };

    void startSession();

    return () => {
      cleanedUpRef.current = true;
      if (ringTimeout) window.clearTimeout(ringTimeout);
      void endCallSession('ended');
    };
  }, [open, mode, callType, chatId, currentUser.uid, currentUser.name, currentUser.email, peer.uid, peer.name, incomingCall?.id, incomingCall?.offer, isEn, stopMediaAndPeer, endCallSession]);

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleVideo = () => {
    const next = !isVideoOff;
    setIsVideoOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const handleHangup = async () => {
    await endCallSession('ended');
    onClose();
  };

  const handleSwitchToChat = async () => {
    await endCallSession('ended');
    onFallbackToChat(
      isEn
        ? 'Switched from call to text consultation.'
        : 'Beralih dari panggilan ke konsultasi chat teks.',
    );
  };

  const formattedDuration = `${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, '0')}`;

  const statusLabel =
    connState === 'initializing'
      ? isEn
        ? 'Preparing microphone & camera...'
        : 'Menyiapkan mikrofon & kamera...'
      : connState === 'ringing'
        ? isEn
          ? 'Ringing...'
          : 'Memanggil...'
        : connState === 'connecting'
          ? isEn
            ? 'Connecting WebRTC peer...'
            : 'Menghubungkan saluran WebRTC...'
          : connState === 'connected'
            ? `${isEn ? 'Connected' : 'Terhubung'} • ${formattedDuration}`
            : connState === 'poor_network'
              ? isEn
                ? 'Unstable bandwidth — consider text chat'
                : 'Sinyal melemah — bisa beralih ke chat teks'
              : connState === 'ended'
                ? isEn
                  ? 'Call ended'
                  : 'Panggilan berakhir'
                : isEn
                  ? 'Connection unavailable'
                  : 'Koneksi tidak tersedia';

  return (
    <ModalSheet
      open={open}
      onClose={() => void handleHangup()}
      mobileVariant={callType === 'video' ? 'fullscreen' : 'sheet'}
      maxWidthClass={callType === 'video' ? 'sm:max-w-3xl' : 'sm:max-w-md'}
      title={
        callType === 'video'
          ? isEn
            ? 'WebRTC Video Teleconsultation'
            : 'Telekonsultasi Video (WebRTC)'
          : isEn
            ? 'WebRTC Voice Consultation'
            : 'Panggilan Suara (WebRTC)'
      }
      description={`${peer.name} • ${statusLabel}`}
    >
      {/* Hidden remote audio element for audio-only and fallback playback */}
      <audio ref={remoteAudioRef} autoPlay className="hidden" />

      {callType === 'video' ? (
        <div className="bg-slate-950 rounded-2xl overflow-hidden w-full min-h-[380px] sm:h-[460px] shadow-xl border border-slate-800 relative flex flex-col justify-between">
          {/* Remote Video Stream or Avatar Backdrop */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className={cn(
              'absolute inset-0 w-full h-full object-cover z-0 transition-opacity',
              hasRemoteVideo && connState === 'connected' ? 'opacity-100' : 'opacity-0',
            )}
          />

          {(!hasRemoteVideo || connState !== 'connected') && (
            <div className="absolute inset-0 z-0 flex flex-col items-center justify-center bg-gradient-to-b from-slate-900 via-[#0F766E]/35 to-slate-950 p-6 text-center">
              <div className="relative mb-3">
                <img
                  src={peer.avatar}
                  alt={peer.name}
                  className="w-24 h-24 rounded-full object-cover border-4 border-emerald-500/40 shadow-2xl"
                />
                {connState === 'ringing' && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-2 border-emerald-400 animate-ping"
                  />
                )}
              </div>
              <p className="text-base font-bold text-white">{peer.name}</p>
              <p className="text-xs text-emerald-300 font-medium mt-1">{statusLabel}</p>
              {errorMessage && (
                <p className="mt-3 max-w-md text-xs text-amber-200 bg-amber-950/70 border border-amber-700/60 px-3.5 py-2 rounded-xl">
                  {errorMessage}
                </p>
              )}
            </div>
          )}

          {/* Top Status Pill */}
          <div className="relative z-10 p-3.5 flex items-center justify-between gap-2 text-white">
            <span className="inline-flex items-center gap-1.5 text-xs bg-black/55 backdrop-blur-md px-3 py-1 rounded-full font-semibold border border-white/15">
              <Wifi
                className={cn(
                  'w-3.5 h-3.5',
                  connState === 'connected'
                    ? 'text-emerald-400'
                    : connState === 'poor_network'
                      ? 'text-amber-400'
                      : 'text-slate-300',
                )}
                aria-hidden="true"
              />
              <span>{statusLabel}</span>
            </span>

            <button
              type="button"
              onClick={() => void handleSwitchToChat()}
              className="min-h-9 px-3 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-bold inline-flex items-center gap-1.5 border border-white/20 cursor-pointer transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Switch to Chat' : 'Fallback ke Chat'}</span>
            </button>
          </div>

          {/* Local Self-View PIP */}
          <div className="absolute bottom-20 right-4 w-24 sm:w-36 h-32 sm:h-44 bg-slate-900 rounded-2xl overflow-hidden border-2 border-white/35 shadow-2xl z-10">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={cn('w-full h-full object-cover scale-x-[-1]', isVideoOff && 'hidden')}
            />
            {isVideoOff && (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 text-xs gap-1.5 text-center p-2">
                <VideoOff className="w-5 h-5" aria-hidden="true" />
                <span>{isEn ? 'Camera Off' : 'Kamera Mati'}</span>
              </div>
            )}
            <span className="absolute bottom-1.5 left-1.5 text-[10px] bg-black/70 text-white px-1.5 py-0.5 rounded">
              {isEn ? 'You' : 'Anda'}
            </span>
          </div>

          {/* Bottom Controls */}
          <div className="relative z-10 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-center gap-4">
            <button
              type="button"
              aria-pressed={isMuted}
              onClick={toggleMute}
              className={cn(
                'w-12 h-12 rounded-full flex items-center justify-center transition-all text-white cursor-pointer',
                isMuted ? 'bg-amber-600' : 'bg-white/20 hover:bg-white/30 backdrop-blur-md',
              )}
              title={isMuted ? (isEn ? 'Unmute' : 'Aktifkan Mikrofon') : isEn ? 'Mute' : 'Bisukan Mikrofon'}
            >
              {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              aria-pressed={isVideoOff}
              onClick={toggleVideo}
              className={cn(
                'w-12 h-12 rounded-full flex items-center justify-center transition-all text-white cursor-pointer',
                isVideoOff ? 'bg-amber-600' : 'bg-white/20 hover:bg-white/30 backdrop-blur-md',
              )}
              title={isVideoOff ? (isEn ? 'Turn Camera On' : 'Nyalakan Kamera') : isEn ? 'Turn Camera Off' : 'Matikan Kamera'}
            >
              {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => void handleHangup()}
              className="w-12 h-12 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-rose-600/40 transition-all cursor-pointer"
              title={isEn ? 'End Call' : 'Akhiri Panggilan'}
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="text-center flex flex-col items-center py-3 space-y-4">
          <div className="relative">
            <img
              src={peer.avatar}
              alt={peer.name}
              className="w-24 h-24 rounded-full object-cover border-4 border-[#0F766E] shadow-md"
            />
            <span
              aria-hidden="true"
              className={cn(
                'absolute bottom-1 right-1 w-4 h-4 border-2 border-white dark:border-slate-900 rounded-full',
                connState === 'connected'
                  ? 'bg-emerald-500'
                  : connState === 'ringing' || connState === 'connecting'
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-slate-400',
              )}
            />
          </div>

          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{peer.name}</h3>
            <p className="text-xs sm:text-sm text-[#0F766E] dark:text-[#5EEAD4] font-semibold mt-0.5">
              {peer.role}
            </p>
            <p
              role="status"
              className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
            >
              <Radio className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
              <span>{statusLabel}</span>
            </p>
          </div>

          {errorMessage && (
            <div className="w-full p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2 text-left">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-center gap-4 pt-2">
            <button
              type="button"
              aria-pressed={isMuted}
              onClick={toggleMute}
              className={cn(
                'w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer',
                isMuted
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700',
              )}
              title={isMuted ? (isEn ? 'Unmute' : 'Aktifkan Mikrofon') : isEn ? 'Mute' : 'Bisukan Mikrofon'}
            >
              {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => void handleHangup()}
              className="w-12 h-12 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
              title={isEn ? 'End Call' : 'Akhiri Panggilan'}
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSwitchToChat()}
            className="text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:underline inline-flex items-center gap-1.5 pt-1 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isEn ? 'Low bandwidth? Switch back to text chat' : 'Sinyal kurang stabil? Lanjutkan lewat chat teks'}</span>
          </button>
        </div>
      )}
    </ModalSheet>
  );
}
