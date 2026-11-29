import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  ExternalLink,
  RotateCcw,
  Mic,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LiveCopilotPanel } from './LiveCopilotPanel.tsx';
import type { ChatMessage, LanguageMode, MarketSnapshot } from '../types/trading.ts';

interface AIStrategistTabProps {
  snapshot: MarketSnapshot | null;
  language: LanguageMode;
}

export const AIStrategistTab: React.FC<AIStrategistTabProps> = ({ snapshot, language }) => {
  const [mode, setMode] = useState<'live' | 'chat'>('live');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Voice recording & TTS playback states
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, transcribing]);

  useEffect(() => {
    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const starterPrompts =
    language === 'roman_urdu'
      ? [
          `${snapshot?.displaySymbol || 'BTC/USDT'} ka abhi trend aur next key level kya hai?`,
          'Aaj market ko move karne wali bari news ya FOMC/CPI event kya hai?',
          '1% risk rule ke sath mujhe swing trading strategy samjhao.',
          'Fake breakout aur real breakout mein farq kaise pehchanein?',
        ]
      : [
          `What is the cleanest trade plan for ${snapshot?.displaySymbol || 'BTC/USDT'} right now?`,
          'What macro catalysts or news are moving crypto and gold today?',
          'Explain how to spot liquidity sweeps vs. true breakouts.',
          'How should I trail my Stop Loss once TP1 hits?',
        ];

  const stopAudioPlayback = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    setPlayingMsgId(null);
  };

  const playMessageVoice = async (msgId: string, text: string, cachedBase64?: string) => {
    if (playingMsgId === msgId) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setTtsLoadingId(msgId);
    setError(null);

    try {
      let audioBase64 = cachedBase64;
      if (!audioBase64) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        const data = (await res.json()) as { audioBase64?: string; error?: string };
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || 'Voice playback failed');
        }
        audioBase64 = data.audioBase64;
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, audioBase64 } : m)),
        );
      }

      const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
      activeAudioRef.current = audio;
      setPlayingMsgId(msgId);
      audio.onended = () => {
        setPlayingMsgId(null);
        activeAudioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingMsgId(null);
        activeAudioRef.current = null;
      };
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to play voice reply');
    } finally {
      setTtsLoadingId(null);
    }
  };

  const sendMessage = async (textToSend: string, speakResponse = false) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const marketContext = snapshot
        ? {
            displaySymbol: snapshot.displaySymbol,
            timeframe: snapshot.timeframe,
            price: snapshot.price,
            change24hPct: snapshot.change24hPct,
            trendBias: snapshot.indicators.trendBias,
            latestRsi: snapshot.indicators.latestRsi,
            latestEma20: snapshot.indicators.latestEma20,
            latestEma50: snapshot.indicators.latestEma50,
            supportLevels: snapshot.indicators.supportLevels,
            resistanceLevels: snapshot.indicators.resistanceLevels,
          }
        : undefined;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
          marketContext,
          language,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        sources?: ChatMessage['sources'];
        timestamp?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Failed to get AI response');
      }

      const msgId = `${Date.now()}-a`;
      const replyText = data.reply || '';
      const assistantMsg: ChatMessage = {
        id: msgId,
        role: 'assistant',
        content: replyText,
        sources: data.sources,
        timestamp: data.timestamp || new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (speakResponse && replyText) {
        await playMessageVoice(msgId, replyText);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chat request failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    stopAudioPlayback();
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const chosenMime =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 400) {
          setError('Voice recording was too short. Please hold or speak clearly.');
          return;
        }

        setTranscribing(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const str = String(reader.result || '');
              const idx = str.indexOf(',');
              resolve(idx >= 0 ? str.slice(idx + 1) : str);
            };
            reader.onerror = () => reject(new Error('Failed to read recorded audio'));
            reader.readAsDataURL(blob);
          });

          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64Audio, mimeType }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok) {
            throw new Error(data.error || 'Transcription failed');
          }
          if (data.transcript) {
            await sendMessage(data.transcript, autoSpeak);
          } else {
            setError('Could not detect speech in audio. Please try again.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice processing failed');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. Please allow mic access in your browser.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="inline-flex items-center gap-1 p-1 bg-[#0F1623] border border-slate-800 rounded-md">
        <button
          type="button"
          onClick={() => setMode('live')}
          className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
            mode === 'live'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Live Voice &amp; Screen
        </button>
        <button
          type="button"
          onClick={() => setMode('chat')}
          className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
            mode === 'chat'
              ? 'bg-slate-800 text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Text &amp; Voice Chat
        </button>
      </div>

      {mode === 'live' ? (
        <LiveCopilotPanel snapshot={snapshot} language={language} />
      ) : (
        <div className="bg-[#0F1623] border border-slate-800/90 rounded-lg flex flex-col h-[calc(100vh-280px)] md:h-[calc(100vh-260px)] min-h-[440px] overflow-hidden">
          {/* Header */}
          <div className="px-4 sm:px-5 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-[#0C121D]">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-semibold text-slate-100">
            Voice &amp; Text AI Trading Strategist
          </h2>
          <p className="text-xs text-slate-400 truncate">
            {snapshot
              ? `Live ${snapshot.displaySymbol} (${snapshot.timeframe}) context · Voice & Search enabled`
              : 'Speak or type in English / Roman Urdu'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md border transition-colors ${
              autoSpeak
                ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                : 'bg-slate-800/60 border-slate-700 text-slate-400'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Auto-Speak</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopAudioPlayback();
                setMessages([]);
                setError(null);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-md transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-5">
            <div className="text-center space-y-2">
              <h3 className="text-base sm:text-lg font-semibold text-slate-100">
                {language === 'roman_urdu'
                  ? 'Bol Kar Ya Likh Kar Trading Sawal Poochein'
                  : 'Speak or Type Your Trading Question'}
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                {language === 'roman_urdu'
                  ? 'Neeche Mic button daba kar Urdu ya English mein bolein — AI aap ki awaaz sun kar live chart aur news ke sath jawab dega aur bol kar sunayega bhi.'
                  : 'Tap the Mic button to ask by voice in English or Urdu/Roman Urdu. Responses automatically use your active chart telemetry and live market search.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {starterPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendMessage(prompt, false)}
                  className="min-h-[48px] p-3.5 text-left text-xs text-slate-200 bg-[#090D16] hover:bg-slate-800/70 border border-slate-800 rounded-md transition-colors leading-relaxed"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-3xl rounded-lg px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#090D16] border border-slate-800 text-slate-200'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>

                {msg.role === 'assistant' && (
                  <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => playMessageVoice(msg.id, msg.content, msg.audioBase64)}
                      disabled={ttsLoadingId === msg.id}
                      className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300 disabled:opacity-50 py-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>
                        {ttsLoadingId === msg.id
                          ? 'Generating Voice...'
                          : playingMsgId === msg.id
                            ? 'Stop Voice'
                            : 'Listen Voice'}
                      </span>
                    </button>

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {msg.sources.slice(0, 3).map((src, idx) => (
                          <a
                            key={idx}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-blue-300 hover:underline max-w-[200px]"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {(loading || transcribing) && (
          <div className="flex justify-start">
            <div className="bg-[#090D16] border border-slate-800 rounded-lg px-4 py-3 text-xs text-slate-400">
              {transcribing
                ? 'Transcribing your voice...'
                : 'Analyzing market context & composing strategy...'}
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-md bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Voice + Text Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input, false);
        }}
        className="p-3 sm:p-4 border-t border-slate-800/80 bg-[#0C121D] flex items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleRecording}
          disabled={loading || transcribing}
          title={recording ? 'Stop recording' : 'Speak question'}
          className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md border transition-colors shrink-0 ${
            recording
              ? 'bg-red-600 border-red-500 text-white'
              : 'bg-[#090D16] border-slate-700 text-slate-200 hover:border-blue-500'
          }`}
        >
          {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            recording
              ? 'Listening... tap stop when done'
              : language === 'roman_urdu'
                ? 'Bol kar ya likh kar sawal poochein...'
                : 'Type or tap Mic to ask by voice...'
          }
          className="flex-1 min-h-[44px] bg-[#090D16] border border-slate-800 rounded-md px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
        />

        <button
          type="submit"
          disabled={loading || transcribing || !input.trim()}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
        </div>
      )}
    </div>
  );
};
