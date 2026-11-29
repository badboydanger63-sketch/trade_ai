import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  PhoneOff,
  PictureInPicture2,
  Radio,
  Sparkles,
} from 'lucide-react';
import type { LanguageMode, MarketSnapshot } from '../types/trading.ts';

interface LiveCopilotPanelProps {
  snapshot: MarketSnapshot | null;
  language: LanguageMode;
}

interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  time: string;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return float32;
}

export const LiveCopilotPanel: React.FC<LiveCopilotPanelProps> = ({
  snapshot,
  language,
}) => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [videoMode, setVideoMode] = useState<'none' | 'screen' | 'camera'>('none');
  const [autoWatch, setAutoWatch] = useState(false);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const canDisplayMedia =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices);

  // Refs for callbacks / intervals to avoid stale closures
  const wsRef = useRef<WebSocket | null>(null);
  const isMutedRef = useRef(false);
  const isLiveRef = useRef(false);

  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const frameIntervalRef = useRef<number | null>(null);
  const autoWatchIntervalRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const appendTranscript = (role: TranscriptEntry['role'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && Date.now() - Number(last.id.split('-')[0]) < 4000) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.replace(/\s+/g, ' ').trim() },
        ];
      }
      return [
        ...prev.slice(-30),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role,
          text: clean,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  };

  const clearPlaybackQueue = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const scheduleAudioChunk = (base64Pcm: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const floatData = pcm16Base64ToFloat32(base64Pcm);
    if (floatData.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, floatData.length, 24000);
    audioBuffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }

    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += audioBuffer.duration;
    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  };

  const stopVideoCapture = () => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setVideoMode('none');
  };

  const stopLiveSession = () => {
    isLiveRef.current = false;
    setStatus('idle');
    setAutoWatch(false);
    stopVideoCapture();

    if (autoWatchIntervalRef.current !== null) {
      window.clearInterval(autoWatchIntervalRef.current);
      autoWatchIntervalRef.current = null;
    }

    clearPlaybackQueue();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, []);

  useEffect(() => {
    if (autoWatchIntervalRef.current !== null) {
      window.clearInterval(autoWatchIntervalRef.current);
      autoWatchIntervalRef.current = null;
    }
    if (autoWatch && status === 'live' && videoMode !== 'none') {
      autoWatchIntervalRef.current = window.setInterval(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'text',
              text:
                language === 'roman_urdu'
                  ? 'Abhi screen/camera par jo trading chart nazar aa raha hai usay dekh kar short update do: price trend, koi pattern ya key risk level?'
                  : 'Briefly review the latest trading chart frame on screen: trend, key pattern, or immediate risk level.',
            }),
          );
        }
      }, 20000);
    }
    return () => {
      if (autoWatchIntervalRef.current !== null) {
        window.clearInterval(autoWatchIntervalRef.current);
        autoWatchIntervalRef.current = null;
      }
    };
  }, [autoWatch, status, videoMode, language]);

  const startFrameStreaming = (stream: MediaStream, mode: 'screen' | 'camera') => {
    stopVideoCapture();
    videoStreamRef.current = stream;
    setVideoMode(mode);

    const videoEl = videoElRef.current;
    if (videoEl) {
      videoEl.srcObject = stream;
      void videoEl.play().catch(() => {});
    }

    // Stop gracefully if user clicks browser's native "Stop sharing" button
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        stopVideoCapture();
        appendTranscript('system', 'Screen/camera sharing ended.');
      };
    }

    frameIntervalRef.current = window.setInterval(() => {
      const ws = wsRef.current;
      const vid = videoElRef.current;
      const canvas = canvasElRef.current;
      if (!isLiveRef.current || !ws || ws.readyState !== WebSocket.OPEN || !vid || !canvas) {
        return;
      }
      if (vid.videoWidth === 0 || vid.videoHeight === 0) return;

      const maxW = 960;
      const scale = Math.min(1, maxW / vid.videoWidth);
      canvas.width = Math.round(vid.videoWidth * scale);
      canvas.height = Math.round(vid.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const base64 = dataUrl.split(',')[1];
      if (base64) {
        ws.send(JSON.stringify({ type: 'video', data: base64 }));
      }
    }, 1250); // <= 1 FPS per Live API rule
  };

  const handleToggleScreenShare = async () => {
    if (videoMode === 'screen') {
      stopVideoCapture();
      return;
    }
    if (!canDisplayMedia) {
      setError(
        language === 'roman_urdu'
          ? 'Is mobile browser mein cross-app screen sharing supported nahi hai. Neeche "Watch via Camera" istemal karein ya Chart Vision mein screenshot upload karein.'
          : 'Screen sharing is not supported by this mobile browser. Use "Watch via Camera" below or upload a chart screenshot in Chart Vision.',
      );
      return;
    }
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 10 } },
        audio: false,
      });
      startFrameStreaming(stream, 'screen');
      appendTranscript(
        'system',
        language === 'roman_urdu'
          ? 'Screen Share chalu hai — ab apna trading app/tab kholein, AI dekh raha hai.'
          : 'Screen sharing active — switch to your trading tab/app and ask your question.',
      );
    } catch {
      setError('Screen share permission was cancelled or blocked.');
    }
  };

  const handleToggleCamera = async () => {
    if (videoMode === 'camera') {
      stopVideoCapture();
      return;
    }
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      startFrameStreaming(stream, 'camera');
      appendTranscript(
        'system',
        language === 'roman_urdu'
          ? 'Camera chalu hai — phone ka camera trading chart ki taraf rakhein.'
          : 'Camera active — point toward your trading chart.',
      );
    } catch {
      setError('Camera permission denied or unavailable.');
    }
  };

  const handlePictureInPicture = async () => {
    const vid = videoElRef.current;
    if (!vid || videoMode === 'none') return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled && vid.requestPictureInPicture) {
        await vid.requestPictureInPicture();
      }
    } catch {
      setError('Picture-in-Picture is not supported in this browser.');
    }
  };

  const startLiveSession = async () => {
    if (status === 'connecting' || status === 'live') return;
    setError(null);
    setStatus('connecting');

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = micStream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      // Keep screen awake during live trading session if supported
      if ('wakeLock' in navigator) {
        try {
          const wl = await (
            navigator as unknown as {
              wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
            }
          ).wakeLock.request('screen');
          wakeLockRef.current = wl;
        } catch {
          // Optional wake lock
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sym = snapshot?.symbol || 'BTCUSDT';
      const tf = snapshot?.timeframe || '1h';
      const wsUrl = `${protocol}//${window.location.host}/ws/live?lang=${encodeURIComponent(language)}&symbol=${encodeURIComponent(sym)}&timeframe=${encodeURIComponent(tf)}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(micStream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        source.connect(processor);
        processor.connect(inputCtx.destination);

        processor.onaudioprocess = (ev) => {
          if (!isLiveRef.current || isMutedRef.current || ws.readyState !== WebSocket.OPEN) {
            return;
          }
          const inputData = ev.inputBuffer.getChannelData(0);
          const base64Pcm = float32ToPcm16Base64(inputData);
          ws.send(JSON.stringify({ type: 'audio', data: base64Pcm }));
        };
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type?: string;
            data?: string;
            text?: string;
            error?: string;
          };

          if (msg.type === 'ready') {
            isLiveRef.current = true;
            setStatus('live');
            appendTranscript(
              'system',
              language === 'roman_urdu'
                ? 'Live Voice active hai. Ab bolein ya Share Screen dabayein!'
                : 'Live Voice connected. Speak now or start Screen Share.',
            );
          } else if (msg.type === 'audio' && msg.data) {
            scheduleAudioChunk(msg.data);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript('user', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript('assistant', msg.text);
          } else if (msg.type === 'interrupted') {
            clearPlaybackQueue();
          } else if (msg.type === 'error') {
            setError(msg.error || 'Live AI session error');
            stopLiveSession();
          } else if (msg.type === 'closed') {
            stopLiveSession();
          }
        } catch {
          // Ignore invalid JSON
        }
      };

      ws.onerror = () => {
        setError('Live WebSocket connection failed.');
        stopLiveSession();
      };

      ws.onclose = () => {
        if (isLiveRef.current) {
          stopLiveSession();
        }
      };
    } catch {
      setError('Microphone permission denied or audio device unavailable.');
      stopLiveSession();
    }
  };

  const sendLiveNudge = (promptText: string) => {
    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'text', text: promptText }));
    appendTranscript('user', promptText);
  };

  return (
    <div className="space-y-4">
      {/* Control Banner */}
      <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Live Voice &amp; Screen Copilot
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {language === 'roman_urdu'
                ? 'Real-time baat karein aur apni TradingView / Binance screen share karein — AI screen dekh kar live guide karega.'
                : 'Stream real-time voice and share your trading screen or phone camera so the AI watches charts with you.'}
            </p>
          </div>

          {status === 'live' ? (
            <button
              type="button"
              onClick={stopLiveSession}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              <PhoneOff className="w-4 h-4" />
              End Live Session
            </button>
          ) : (
            <button
              type="button"
              onClick={startLiveSession}
              disabled={status === 'connecting'}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              <Radio className="w-4 h-4" />
              {status === 'connecting' ? 'Connecting Live AI...' : 'Start Live Voice'}
            </button>
          )}
        </div>

        {/* Live Action Controls */}
        {status === 'live' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors ${
                muted
                  ? 'bg-red-500/15 border-red-500/40 text-red-300'
                  : 'bg-[#090D16] border-slate-700 text-slate-200 hover:border-slate-600'
              }`}
            >
              {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-emerald-400" />}
              <span>{muted ? 'Mic Muted' : 'Mic Live'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleScreenShare}
              className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors ${
                videoMode === 'screen'
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-[#090D16] border-slate-700 text-slate-200 hover:border-blue-500'
              }`}
            >
              {videoMode === 'screen' ? (
                <MonitorOff className="w-4 h-4" />
              ) : (
                <Monitor className="w-4 h-4" />
              )}
              <span>{videoMode === 'screen' ? 'Stop Screen Share' : 'Share Screen'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleCamera}
              className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors ${
                videoMode === 'camera'
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-[#090D16] border-slate-700 text-slate-200 hover:border-blue-500'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>{videoMode === 'camera' ? 'Stop Camera' : 'Watch via Camera'}</span>
            </button>

            {videoMode !== 'none' && (
              <>
                <button
                  type="button"
                  onClick={() => setAutoWatch((v) => !v)}
                  className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors ${
                    autoWatch
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#090D16] border-slate-700 text-slate-300'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{autoWatch ? 'Auto-Watch: ON (20s)' : 'Auto-Watch: OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handlePictureInPicture}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-700 bg-[#090D16] text-slate-300 hover:text-white"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Mini Float</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Honest Platform & Background Note */}
        <div className="p-3 rounded-md bg-[#090D16] border border-slate-800/80 text-xs text-slate-400 leading-relaxed">
          {canDisplayMedia ? (
            language === 'roman_urdu' ? (
              <span>
                <strong className="text-slate-200">Desktop aur Supported Android Browsers:</strong>{' '}
                &ldquo;Share Screen&rdquo; dabane ke baad aap apna TradingView / Binance tab ya window select karein aur us app par chale jayein — Live Voice background mein screen dekhta rahega aur bolega. (Mobile iOS/kuch phone browsers security ki wajah se doosri apps ki screen capture block karte hain; wahan aap &ldquo;Watch via Camera&rdquo; ya Chart Vision use kar sakte hain.)
              </span>
            ) : (
              <span>
                <strong className="text-slate-200">Background Screen Watching:</strong> Click
                &ldquo;Share Screen&rdquo;, select your TradingView/Binance window or browser tab, and switch to it — Live Voice continues watching frames and speaking while you trade. Note: iOS Safari and some mobile browsers restrict cross-app screen capture; use &ldquo;Watch via Camera&rdquo; or Chart Vision screenshots on restricted phones.
              </span>
            )
          ) : (
            <span>
              <strong className="text-slate-200">Mobile Browser Notice:</strong>{' '}
              {language === 'roman_urdu'
                ? 'Aap ka mobile browser doosri apps ki screen capture allow nahi karta (yeh Android/iOS browser ki security limit hai). Aap "Start Live Voice" + "Watch via Camera" se kisi doosri screen ka chart dikha kar live guide le sakte hain, ya Chart Vision mein screenshot upload kar sakte hain.'
                : 'This mobile browser restricts cross-app screen capture. Use "Start Live Voice" with "Watch via Camera" to point at any chart screen, or upload screenshots in Chart Vision.'}
            </span>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}
      </div>

      {/* Preview + Live Transcript Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Live Video/Screen Feed Preview */}
        <div className="lg:col-span-5 bg-[#0F1623] border border-slate-800/90 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800/80 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Live Visual Feed</span>
            <span className="font-mono text-slate-400">
              {videoMode === 'screen'
                ? 'Screen Stream (1 FPS)'
                : videoMode === 'camera'
                  ? 'Camera Stream (1 FPS)'
                  : 'Audio Only'}
            </span>
          </div>

          <div className="aspect-video bg-[#090D16] flex items-center justify-center relative">
            <video
              ref={videoElRef}
              muted
              playsInline
              className={`w-full h-full object-contain ${videoMode === 'none' ? 'hidden' : 'block'}`}
            />
            {videoMode === 'none' && (
              <div className="text-center px-6 py-8 space-y-1.5">
                <Monitor className="w-7 h-7 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">
                  {status === 'live'
                    ? 'Tap "Share Screen" or "Watch via Camera" above so the AI can see your chart.'
                    : 'Start Live Voice first to enable screen or camera vision.'}
                </p>
              </div>
            )}
          </div>

          <canvas ref={canvasElRef} className="hidden" />

          {status === 'live' && videoMode !== 'none' && (
            <div className="p-3 border-t border-slate-800/80 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  sendLiveNudge(
                    language === 'roman_urdu'
                      ? 'Abhi screen par jo chart hai isay analyze karo: trend, entry aur stop loss batao.'
                      : 'Analyze the chart on my screen right now: trend, potential entry, and stop loss.',
                  )
                }
                className="flex-1 min-h-[40px] px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-md transition-colors"
              >
                Analyze Screen Now
              </button>
            </div>
          )}
        </div>

        {/* Live Transcript Log */}
        <div className="lg:col-span-7 bg-[#0F1623] border border-slate-800/90 rounded-lg flex flex-col h-[340px] sm:h-[380px] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800/80 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200">Live Voice Transcript</span>
            <span className="text-slate-400">
              {status === 'live' ? 'Connected · Speak naturally' : 'Standby'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {transcripts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                  {language === 'roman_urdu'
                    ? 'Start Live Voice dabayein aur apni screen share karein. Aap beech mein bol kar AI ko rok bhi sakte hain aur naya sawal pooch sakte hain.'
                    : 'Tap Start Live Voice, share your trading screen or camera, and speak naturally. You can interrupt the AI at any moment.'}
                </p>
              </div>
            ) : (
              transcripts.map((t) => (
                <div
                  key={t.id}
                  className={`text-xs leading-relaxed ${
                    t.role === 'system'
                      ? 'text-slate-500 italic'
                      : t.role === 'user'
                        ? 'text-blue-300'
                        : 'text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px] text-slate-500 mr-2">{t.time}</span>
                  <span className="font-semibold mr-1.5">
                    {t.role === 'user' ? 'You:' : t.role === 'assistant' ? 'TradeMaster:' : ''}
                  </span>
                  <span>{t.text}</span>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
};
