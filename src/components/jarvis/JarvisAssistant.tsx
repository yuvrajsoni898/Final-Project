import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
  Minus,
  Trash2,
  SlidersHorizontal,
  Square,
  Sparkles,
  WifiOff,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Radio,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  getSpeechVoices,
  subscribeToVoicesChanged,
  startSingleVoiceCapture,
  startWakePhraseListener,
  speakText,
  stopSpeaking,
  RecognitionSession,
  SPEECH_RECOGNITION_LANGUAGES,
} from '../../services/voiceService';
import {
  JarvisMessage,
  JarvisPendingClarification,
  JarvisPendingConfirmation,
  processJarvisInput,
  confirmJarvisPendingAction,
} from '../../services/jarvisEngine';

interface JarvisAssistantProps {
  onDataMutated: () => void;
  onOpenAddExpenseModal?: () => void;
  onOpenAddIncomeModal?: () => void;
}

type JarvisVisualState = 'idle' | 'listening' | 'processing' | 'speaking' | 'confirming';

const JARVIS_SUGGESTED_COMMANDS = [
  'Show my balance',
  "Show today's expenses",
  'Add 200 rupees for food',
  'Less 50 from last expense',
  'Set monthly food budget to 3000',
  'Which category costs me the most?',
  'Open friends split',
  'Open analytics',
  'Switch to light mode',
];

const SOUND_BAR_DELAYS = [0, 0.12, 0.24, 0.08, 0.3, 0.16, 0.38, 0.1, 0.26, 0.14];

const JarvisOrbVisualizer: React.FC<{
  state: JarvisVisualState;
  compact?: boolean;
}> = ({ state, compact = false }) => {
  const isListening = state === 'listening';
  const isProcessing = state === 'processing';
  const isSpeaking = state === 'speaking';
  const isConfirming = state === 'confirming';

  const ringColor = isConfirming
    ? 'border-amber-400/80 shadow-[0_0_20px_rgba(251,191,36,0.45)]'
    : isListening
    ? 'border-cyan-300 shadow-[0_0_28px_rgba(34,211,238,0.65)]'
    : isSpeaking
    ? 'border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.6)]'
    : 'border-cyan-500/50 shadow-[0_0_16px_rgba(6,182,212,0.3)]';

  const sizeClass = compact ? 'w-11 h-11' : 'w-20 h-20';
  const innerClass = compact ? 'w-6 h-6' : 'w-11 h-11';

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div className={`relative flex items-center justify-center ${sizeClass}`}>
        {/* Outer Glowing Halo */}
        <div
          className={`absolute inset-0 rounded-full blur-md transition-all duration-300 ${
            isListening
              ? 'bg-cyan-400/45 jarvis-halo-pulse'
              : isSpeaking
              ? 'bg-sky-400/40 jarvis-halo-pulse'
              : isConfirming
              ? 'bg-amber-400/35 jarvis-halo-pulse'
              : 'bg-cyan-500/20'
          }`}
        />

        {/* Rotating Outer Arc Ring */}
        <div
          className={`absolute inset-0 rounded-full border-2 border-dashed ${ringColor} ${
            isProcessing ? 'jarvis-spin-cw-fast' : 'jarvis-spin-cw'
          }`}
        />

        {/* Counter-Rotating Inner Segmented Ring */}
        {!compact && (
          <div className="absolute inset-2 rounded-full border border-t-cyan-300 border-r-transparent border-b-sky-500/70 border-l-transparent jarvis-spin-ccw" />
        )}

        {/* Core Reactor Circle */}
        <div
          className={`relative ${innerClass} rounded-full flex items-center justify-center border transition-all duration-300 ${
            isConfirming
              ? 'bg-gradient-to-br from-amber-500/40 to-cyan-600/30 border-amber-300/70'
              : 'bg-gradient-to-br from-cyan-400/30 via-sky-500/25 to-blue-700/40 border-cyan-300/70'
          }`}
        >
          <div
            className={`rounded-full ${compact ? 'w-2.5 h-2.5' : 'w-4 h-4'} ${
              isListening
                ? 'bg-cyan-300 animate-ping'
                : isConfirming
                ? 'bg-amber-300'
                : 'bg-cyan-300 shadow-[0_0_12px_#22d3ee]'
            }`}
          />
        </div>
      </div>

      {/* Sound-Wave Equalizer */}
      {!compact && (
        <div className="flex items-center justify-center gap-1 h-5" aria-hidden="true">
          {SOUND_BAR_DELAYS.map((delay, idx) => (
            <span
              key={idx}
              className={`w-1 rounded-full transition-all duration-200 ${
                isListening || isSpeaking
                  ? 'h-4 bg-gradient-to-t from-blue-500 to-cyan-300 jarvis-wave-bar'
                  : isProcessing
                  ? 'h-3 bg-cyan-400/80 jarvis-wave-bar'
                  : 'h-1.5 bg-cyan-500/35'
              }`}
              style={
                isListening || isSpeaking || isProcessing
                  ? { animationDelay: `${delay}s` }
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const JarvisAssistant: React.FC<JarvisAssistantProps> = ({
  onDataMutated,
  onOpenAddExpenseModal,
  onOpenAddIncomeModal,
}) => {
  const { user, profile, updateProfile, signOut } = useAuth();
  const { setTheme, setHeroTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [visualState, setVisualState] = useState<JarvisVisualState>('idle');
  const [inputText, setInputText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Voice Settings (persisted per user preference)
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    return localStorage.getItem('pocketpilot_jarvis_muted') === 'true';
  });
  const [speechRate, setSpeechRate] = useState<number>(() => {
    const saved = parseFloat(localStorage.getItem('pocketpilot_jarvis_rate') || '1.0');
    return Number.isFinite(saved) && saved >= 0.65 && saved <= 1.6 ? saved : 1.0;
  });
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>(() => {
    return localStorage.getItem('pocketpilot_jarvis_voice') || '';
  });
  const [recognitionLang, setRecognitionLang] = useState<string>(() => {
    return localStorage.getItem('pocketpilot_jarvis_rec_lang') || 'en-IN';
  });
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [isMicCapturing, setIsMicCapturing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getSpeechVoices()
  );

  const [pendingConfirmation, setPendingConfirmation] =
    useState<JarvisPendingConfirmation | null>(null);
  const [pendingClarification, setPendingClarification] =
    useState<JarvisPendingClarification | null>(null);

  const storageKey = `pocketpilot_jarvis_history_${user?.id || 'guest'}`;

  const createWelcomeMessage = useCallback(
    (): JarvisMessage => ({
      id: `jarvis-welcome-${Date.now()}`,
      role: 'assistant',
      content: `Systems online, ${profile?.name || 'Pilot'}. I am J.A.R.V.I.S., your voice-enabled financial co-pilot. Ask about your balances, add expenses, set budgets, or control PocketPilot tabs using voice or text.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      source: 'rule-based',
    }),
    [profile?.name]
  );

  const [messages, setMessages] = useState<JarvisMessage[]>(() => {
    const raw = sessionStorage.getItem(storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as JarvisMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // ignore invalid storage
      }
    }
    return [createWelcomeMessage()];
  });

  const recognitionRef = useRef<RecognitionSession | null>(null);
  const wakeSessionRef = useRef<RecognitionSession | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const speechRecSupported = isSpeechRecognitionSupported();
  const speechSynthSupported = isSpeechSynthesisSupported();

  // Sync user chat history key when user changes
  useEffect(() => {
    const raw = sessionStorage.getItem(storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as JarvisMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      } catch {
        // ignore
      }
    }
    setMessages([createWelcomeMessage()]);
    setPendingConfirmation(null);
    setPendingClarification(null);
  }, [storageKey, createWelcomeMessage]);

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(messages));
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized, storageKey]);

  // Network connectivity listener
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load TTS voices dynamically
  useEffect(() => {
    setAvailableVoices(getSpeechVoices());
    const unsub = subscribeToVoicesChanged((voices) => setAvailableVoices(voices));
    return unsub;
  }, []);

  // Persist voice preferences
  useEffect(() => {
    localStorage.setItem('pocketpilot_jarvis_muted', String(isMuted));
  }, [isMuted]);

  useEffect(() => {
    localStorage.setItem('pocketpilot_jarvis_rate', String(speechRate));
  }, [speechRate]);

  useEffect(() => {
    if (selectedVoiceURI) {
      localStorage.setItem('pocketpilot_jarvis_voice', selectedVoiceURI);
    }
  }, [selectedVoiceURI]);

  useEffect(() => {
    localStorage.setItem('pocketpilot_jarvis_rec_lang', recognitionLang);
  }, [recognitionLang]);

  const micDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up speech recognition & TTS on unmount
  useEffect(() => {
    return () => {
      if (micDelayTimerRef.current) clearTimeout(micDelayTimerRef.current);
      recognitionRef.current?.abort();
      wakeSessionRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const handleStopSpeaking = useCallback(() => {
    stopSpeaking();
    setVisualState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  const speakResponse = useCallback(
    (text: string, suppress = false) => {
      if (suppress || isMuted || !speechSynthSupported) return;
      speakText(text, {
        rate: speechRate,
        voiceURI: selectedVoiceURI || undefined,
        muted: isMuted,
        onStart: () => setVisualState('speaking'),
        onEnd: () =>
          setVisualState((prev) => (prev === 'speaking' ? 'idle' : prev)),
        onError: () =>
          setVisualState((prev) => (prev === 'speaking' ? 'idle' : prev)),
      });
    },
    [isMuted, speechRate, selectedVoiceURI, speechSynthSupported]
  );

  const runCommand = useCallback(
    async (rawText: string) => {
      const commandText = rawText.trim();
      if (!commandText || !user) return;

      handleStopSpeaking();
      setVoiceError(null);
      setInputText('');
      setInterimTranscript('');

      const userMsg: JarvisMessage = {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        content: commandText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: 'action',
      };

      setMessages((prev) => [...prev, userMsg]);
      setVisualState('processing');

      const result = await processJarvisInput(commandText, {
        userId: user.id,
        profile,
        history: messages,
        pendingConfirmation,
        pendingClarification,
        navigate: (path) => navigate(path),
        setTheme: (mode) => setTheme(mode),
        setHeroTheme: (hero) => setHeroTheme(hero),
        onOpenAddExpenseModal,
        onOpenAddIncomeModal,
        onSignOut: signOut,
        updateProfileBudget: async (amt) => {
          await updateProfile({ monthly_budget: amt });
        },
        onDataMutated,
        onMinimize: () => setIsMinimized(true),
        onStopSpeaking: handleStopSpeaking,
      });

      if (result.pendingConfirmation !== undefined) {
        setPendingConfirmation(result.pendingConfirmation);
      } else {
        setPendingConfirmation(null);
      }

      if (result.pendingClarification !== undefined) {
        setPendingClarification(result.pendingClarification);
      } else {
        setPendingClarification(null);
      }

      const assistantMsg: JarvisMessage = {
        id: `jar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        content: result.reply,
        explanation: result.explanation,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: result.source,
        actionExecuted: result.actionExecuted,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (result.pendingConfirmation) {
        setVisualState('confirming');
      } else {
        setVisualState('idle');
      }

      speakResponse(result.reply, Boolean(result.suppressSpeech));
    },
    [
      user,
      profile,
      messages,
      pendingConfirmation,
      pendingClarification,
      navigate,
      setTheme,
      setHeroTheme,
      onOpenAddExpenseModal,
      onOpenAddIncomeModal,
      signOut,
      updateProfile,
      onDataMutated,
      handleStopSpeaking,
      speakResponse,
    ]
  );

  // Opt-in wake phrase lifecycle ("Hey PocketPilot")
  useEffect(() => {
    wakeSessionRef.current?.abort();
    wakeSessionRef.current = null;

    if (!wakeWordEnabled || !user || !speechRecSupported || isMicCapturing) return;

    const session = startWakePhraseListener({
      wakePhrase: 'hey pocketpilot',
      lang: recognitionLang,
      onWakeTriggered: (inlineCommand) => {
        setIsOpen(true);
        setIsMinimized(false);
        if (inlineCommand) {
          runCommand(inlineCommand);
        } else {
          speakResponse('Listening, Pilot. How can I assist you?');
          setInterimTranscript('');
        }
      },
      onError: (errMsg, fatal) => {
        setVoiceError(errMsg);
        if (fatal) {
          setWakeWordEnabled(false);
          showToast(errMsg, 'error');
        }
      },
    });

    wakeSessionRef.current = session;
    return () => {
      session?.abort();
    };
  }, [wakeWordEnabled, user, speechRecSupported, isMicCapturing, recognitionLang, runCommand, speakResponse, showToast]);

  const handleToggleMic = () => {
    if (!speechRecSupported) {
      setVoiceError(
        'Voice input is not supported in this browser. You can still use text commands below.'
      );
      return;
    }

    if (visualState === 'listening') {
      recognitionRef.current?.stop();
      setIsMicCapturing(false);
      setVisualState('idle');
      return;
    }

    // Pause wake listener & halt TTS output before opening push-to-talk mic
    const wasSpeaking = visualState === 'speaking';
    wakeSessionRef.current?.abort();
    wakeSessionRef.current = null;
    handleStopSpeaking();
    setVoiceError(null);
    setInterimTranscript('');
    setIsMicCapturing(true);

    const startCapture = () => {
      const session = startSingleVoiceCapture({
        lang: recognitionLang,
        onStart: () => {
          setVisualState('listening');
        },
        onInterim: (text) => {
          setInterimTranscript(text);
        },
        onFinal: (finalTranscript) => {
          setInterimTranscript('');
          setIsMicCapturing(false);
          runCommand(finalTranscript);
        },
        onError: (errMsg, denied) => {
          setVoiceError(errMsg);
          setIsMicCapturing(false);
          setVisualState('idle');
          if (denied) {
            showToast('Microphone permission denied', 'error');
          }
        },
        onEnd: () => {
          setIsMicCapturing(false);
          setVisualState((prev) => (prev === 'listening' ? 'idle' : prev));
        },
      });

      recognitionRef.current = session;
      if (!session) {
        setIsMicCapturing(false);
      }
    };

    if (micDelayTimerRef.current) clearTimeout(micDelayTimerRef.current);
    if (wasSpeaking || wakeWordEnabled) {
      micDelayTimerRef.current = setTimeout(startCapture, 180);
    } else {
      startCapture();
    }
  };

  const handleConfirmPending = async () => {
    if (!pendingConfirmation || !user) return;
    setVisualState('processing');
    const result = await confirmJarvisPendingAction(pendingConfirmation, {
      userId: user.id,
      profile,
      history: messages,
      pendingConfirmation,
      pendingClarification: null,
      navigate: (path) => navigate(path),
      setTheme: (mode) => setTheme(mode),
      setHeroTheme: (hero) => setHeroTheme(hero),
      onOpenAddExpenseModal,
      onOpenAddIncomeModal,
      onSignOut: signOut,
      onDataMutated,
      onMinimize: () => setIsMinimized(true),
      onStopSpeaking: handleStopSpeaking,
    });

    setPendingConfirmation(null);
    setVisualState('idle');
    setMessages((prev) => [
      ...prev,
      {
        id: `jar-confirm-${Date.now()}`,
        role: 'assistant',
        content: result.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: result.source,
        actionExecuted: result.actionExecuted,
      },
    ]);
    speakResponse(result.reply);
  };

  const handleCancelPending = () => {
    if (!pendingConfirmation) return;
    const actionTitle = pendingConfirmation.title;
    setPendingConfirmation(null);
    setVisualState('idle');
    const msg = `Cancelled "${actionTitle}". No changes were made.`;
    setMessages((prev) => [
      ...prev,
      {
        id: `jar-cancel-${Date.now()}`,
        role: 'assistant',
        content: msg,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        source: 'action',
      },
    ]);
    speakResponse(msg);
  };

  const handleClearHistory = () => {
    handleStopSpeaking();
    setPendingConfirmation(null);
    setPendingClarification(null);
    const fresh = createWelcomeMessage();
    setMessages([fresh]);
    sessionStorage.setItem(storageKey, JSON.stringify([fresh]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || visualState === 'processing') return;
    runCommand(inputText);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (visualState === 'speaking') {
        handleStopSpeaking();
      } else {
        setIsOpen(false);
      }
    }
  };

  if (!user) return null;

  const statusBadgeText: Record<JarvisVisualState, string> = {
    idle: isOnline ? 'ONLINE' : 'OFFLINE · LOCAL MODE',
    listening: 'LISTENING',
    processing: 'PROCESSING',
    speaking: 'SPEAKING',
    confirming: 'AWAITING CONFIRMATION',
  };

  return (
    <div className="no-print">
      {/* Floating JARVIS Launch Orb / Minimized Pill */}
      {(!isOpen || isMinimized) && (
        <button
          type="button"
          onClick={() => {
            setIsOpen(true);
            setIsMinimized(false);
          }}
          aria-label={isMinimized ? 'Restore JARVIS Assistant' : 'Open JARVIS Assistant'}
          className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 group flex items-center gap-2.5 p-1.5 pr-3.5 rounded-full bg-[#050b1a]/95 border border-cyan-400/50 shadow-[0_0_25px_rgba(6,182,212,0.35)] hover:shadow-[0_0_32px_rgba(34,211,238,0.6)] hover:border-cyan-300 backdrop-blur-xl transition-all duration-300 active:scale-95"
        >
          <JarvisOrbVisualizer state={visualState} compact />
          <div className="text-left">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold tracking-wider text-cyan-300">
                J.A.R.V.I.S.
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  visualState === 'listening'
                    ? 'bg-cyan-300 animate-ping'
                    : visualState === 'speaking'
                    ? 'bg-sky-400 animate-pulse'
                    : 'bg-emerald-400'
                }`}
              />
            </div>
            <span className="block text-[10px] font-medium text-slate-300 leading-tight">
              {isMinimized ? 'Minimized · Tap to open' : 'Voice & AI Co-Pilot'}
            </span>
          </div>
        </button>
      )}

      {/* Futuristic JARVIS HUD Panel */}
      {isOpen && !isMinimized && (
        <section
          role="dialog"
          aria-label="J.A.R.V.I.S. Financial Assistant"
          onKeyDown={handleKeyDown}
          className="fixed inset-x-2 bottom-20 top-16 sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[430px] sm:h-[640px] sm:max-h-[85vh] z-50 flex flex-col rounded-2xl overflow-hidden bg-[#040917]/95 text-slate-100 border border-cyan-500/40 shadow-[0_0_50px_rgba(6,182,212,0.22)] backdrop-blur-2xl animate-fade-in"
        >
          {/* Subtle Top Electric Scanline */}
          <div className="h-[2px] w-full bg-gradient-to-r from-blue-600 via-cyan-300 to-blue-600 shrink-0" />

          {/* Header Bar */}
          <div className="flex items-center justify-between gap-1.5 px-3 sm:px-4 py-3 border-b border-cyan-500/20 bg-[#071024]/90 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-300 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs sm:text-sm font-extrabold tracking-wider sm:tracking-widest text-cyan-200 whitespace-nowrap shrink-0">
                    J.A.R.V.I.S.
                  </h2>
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full border truncate max-w-[88px] sm:max-w-none ${
                      visualState === 'listening'
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50 animate-pulse'
                        : visualState === 'speaking'
                        ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                        : visualState === 'confirming'
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                        : !isOnline
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                    }`}
                  >
                    {statusBadgeText[visualState]}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate">
                  Authorized PocketPilot Voice &amp; Action Core
                </p>
              </div>
            </div>

            {/* Header Utility Controls */}
            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!isMuted) handleStopSpeaking();
                  setIsMuted((prev) => !prev);
                }}
                aria-label={isMuted ? 'Unmute voice responses' : 'Mute voice responses'}
                title={isMuted ? 'Unmute voice responses' : 'Mute voice responses'}
                className={`p-1.5 rounded-lg transition-colors ${
                  isMuted
                    ? 'text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10'
                    : 'text-cyan-300 bg-cyan-500/15 hover:bg-cyan-500/25'
                }`}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                aria-label="Voice settings"
                title="Voice settings"
                className={`p-1.5 rounded-lg transition-colors ${
                  showSettings
                    ? 'text-cyan-200 bg-cyan-500/20'
                    : 'text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleClearHistory}
                aria-label="Clear conversation history"
                title="Clear conversation"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                aria-label="Minimize assistant"
                title="Minimize"
                className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10 transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  handleStopSpeaking();
                  recognitionRef.current?.abort();
                  setIsOpen(false);
                }}
                aria-label="Close JARVIS assistant"
                title="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Voice Settings Drawer */}
          {showSettings && (
            <div className="px-4 py-3 border-b border-cyan-500/20 bg-[#060f23] space-y-3 text-xs shrink-0">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="jarvis-rate" className="text-slate-300 font-medium">
                  Speech Rate ({speechRate.toFixed(2)}x)
                </label>
                <input
                  id="jarvis-rate"
                  type="range"
                  min="0.7"
                  max="1.5"
                  step="0.05"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                  className="w-36 accent-cyan-400"
                />
              </div>

              {speechRecSupported && (
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="jarvis-rec-lang" className="text-slate-300 font-medium shrink-0">
                    Speech Accent
                  </label>
                  <select
                    id="jarvis-rec-lang"
                    value={recognitionLang}
                    onChange={(e) => setRecognitionLang(e.target.value)}
                    className="flex-1 max-w-[230px] px-2.5 py-1 rounded-lg bg-[#09152e] border border-cyan-500/30 text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  >
                    {SPEECH_RECOGNITION_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {speechSynthSupported && (
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="jarvis-voice-select" className="text-slate-300 font-medium shrink-0">
                    Voice
                  </label>
                  <select
                    id="jarvis-voice-select"
                    value={selectedVoiceURI}
                    onChange={(e) => setSelectedVoiceURI(e.target.value)}
                    className="flex-1 max-w-[230px] px-2.5 py-1 rounded-lg bg-[#09152e] border border-cyan-500/30 text-slate-200 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  >
                    <option value="">System Default Voice</option>
                    {availableVoices.slice(0, 25).map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-cyan-500/15">
                <div>
                  <span className="font-semibold text-cyan-200 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-cyan-400" />
                    Wake Phrase (&ldquo;Hey PocketPilot&rdquo;)
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    {speechRecSupported
                      ? 'Opt-in only: uses local browser Speech API while active.'
                      : 'Unsupported in this browser.'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={wakeWordEnabled}
                  disabled={!speechRecSupported}
                  onChange={(e) => setWakeWordEnabled(e.target.checked)}
                  aria-label="Enable Hey PocketPilot wake phrase"
                  className="w-4 h-4 accent-cyan-400"
                />
              </div>
            </div>
          )}

          {/* Futuristic Core Visualizer & Speaking/Offline Telemetry */}
          <div className="px-4 py-3 bg-gradient-to-b from-[#071128] to-[#040917] border-b border-cyan-500/15 flex items-center justify-between gap-4 shrink-0">
            <JarvisOrbVisualizer state={visualState} />

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  {visualState === 'listening'
                    ? 'Listening to command...'
                    : visualState === 'processing'
                    ? 'Analyzing database...'
                    : visualState === 'speaking'
                    ? 'Synthesizing voice...'
                    : visualState === 'confirming'
                    ? 'Action confirmation required'
                    : 'Ready for voice or text'}
                </span>

                {visualState === 'speaking' && (
                  <button
                    type="button"
                    onClick={handleStopSpeaking}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold hover:bg-rose-500/30 transition-colors"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    Stop
                  </button>
                )}
              </div>

              {interimTranscript ? (
                <p className="text-xs italic text-cyan-200 bg-cyan-500/10 border border-cyan-500/25 rounded-lg px-2.5 py-1.5 truncate">
                  &ldquo;{interimTranscript}&rdquo;
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Try &ldquo;Add 200 rupees for food&rdquo;, &ldquo;Set food budget to 3000&rdquo;, or &ldquo;Compare this month with last month&rdquo;.
                </p>
              )}
            </div>
          </div>

          {/* Offline or Voice Error Notice */}
          {(!isOnline || voiceError) && (
            <div className="px-3.5 py-2 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-2 text-[11px] text-amber-200 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {!isOnline ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                )}
                <span className="truncate">
                  {voiceError ||
                    'Internet offline. Local financial analytics & cached ledger commands remain available.'}
                </span>
              </div>
              {voiceError && (
                <button
                  type="button"
                  onClick={() => setVoiceError(null)}
                  className="text-amber-300 hover:text-white shrink-0"
                  aria-label="Dismiss voice notice"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Conversation History */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white rounded-br-sm shadow-md shadow-cyan-950/50'
                      : 'bg-[#0b1631] border border-cyan-500/25 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {m.content}

                  {m.explanation && (
                    <p className="mt-2 pt-1.5 border-t border-cyan-500/20 text-[11px] text-cyan-200/80">
                      {m.explanation}
                    </p>
                  )}

                  <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] opacity-75">
                    <span>{m.timestamp}</span>
                    {m.role === 'assistant' && (
                      <span className="inline-flex items-center gap-1 text-cyan-300 font-semibold">
                        {m.actionExecuted ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Action Verified</span>
                          </>
                        ) : m.source === 'gemini' ? (
                          <>
                            <Sparkles className="w-3 h-3" />
                            <span>Edge AI + DB</span>
                          </>
                        ) : (
                          <span>Verified Ledger</span>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Destructive Action Confirmation Box */}
          {pendingConfirmation && (
            <div className="mx-3 mb-2 p-3 rounded-xl bg-amber-500/10 border border-amber-400/50 space-y-2 shrink-0">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-200">{pendingConfirmation.title}</p>
                  <p className="text-[11px] text-slate-200 truncate">
                    {pendingConfirmation.description}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelPending}
                  className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPending}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                >
                  {pendingConfirmation.action === 'sign_out' ? 'Confirm Sign Out' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          )}

          {/* Suggested Command Chips */}
          <div className="px-3 py-2 border-t border-cyan-500/15 bg-[#060f23]/90 flex items-center gap-1.5 overflow-x-auto shrink-0">
            {JARVIS_SUGGESTED_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={visualState === 'processing'}
                onClick={() => runCommand(cmd)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-[#0b1938] hover:bg-cyan-500/20 border border-cyan-500/30 hover:border-cyan-300/60 text-[11px] font-medium text-cyan-200 transition-all whitespace-nowrap disabled:opacity-50"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Bottom Voice + Text Input Dock */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-cyan-500/25 bg-[#050c1d] flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={
                visualState === 'listening' ? 'Stop voice listening' : 'Start voice command'
              }
              title={
                speechRecSupported
                  ? visualState === 'listening'
                    ? 'Stop listening'
                    : 'Tap to speak command'
                  : 'Speech recognition unavailable in this browser'
              }
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                !speechRecSupported
                  ? 'bg-slate-800/80 text-slate-500 border border-slate-700 cursor-not-allowed'
                  : visualState === 'listening'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.8)] animate-pulse'
                  : 'bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/40'
              }`}
            >
              {speechRecSupported ? (
                <Mic className="w-4 h-4" />
              ) : (
                <MicOff className="w-4 h-4" />
              )}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask JARVIS or speak a command..."
              aria-label="Ask JARVIS or enter command"
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#0b1631] border border-cyan-500/30 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || visualState === 'processing'}
              aria-label="Send command"
              className="w-10 h-10 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/25 disabled:opacity-40 transition-all"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}
    </div>
  );
};
