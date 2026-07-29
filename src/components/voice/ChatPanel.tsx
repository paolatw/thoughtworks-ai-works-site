'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { useVoiceSessionStore } from '@/lib/stores/voice-session-store';
import { ToolCallIndicator } from './ToolCallIndicator';
import { assetPath } from '@/lib/utils';
import avatarMessageIcon from '@/assets/avatar_message_icon.png';
import userMessageIcon from '@/assets/user_message_icon.png';

const SLEEP_TIMEOUT = 5000;

export function ChatPanel() {
  const sessionState = useVoiceSessionStore((s) => s.sessionState);
  const agentState = useVoiceSessionStore((s) => s.agentState);
  const transcripts = useVoiceSessionStore((s) => s.transcripts);
  const toolActivity = useVoiceSessionStore((s) => s.toolActivity);
  const isChatPanelOpen = useVoiceSessionStore((s) => s.isChatPanelOpen);
  const toggleChatPanel = useVoiceSessionStore((s) => s.toggleChatPanel);
  const sendTextMessage = useVoiceSessionStore((s) => s.sendTextMessage);

  const [textInput, setTextInput] = useState('');
  const [isSleeping, setIsSleeping] = useState(false);
  const showToolCalls = false;
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isConnected = sessionState === 'connected';

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, toolActivity, agentState]);

  const resetSleep = useCallback(() => {
    setIsSleeping(false);
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current = setTimeout(() => {
      if (document.activeElement !== inputRef.current) {
        setIsSleeping(true);
      }
    }, SLEEP_TIMEOUT);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !isChatPanelOpen) return;

    resetSleep();
    panel.addEventListener('mousemove', resetSleep);
    panel.addEventListener('mousedown', resetSleep);

    return () => {
      panel.removeEventListener('mousemove', resetSleep);
      panel.removeEventListener('mousedown', resetSleep);
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, [isChatPanelOpen, resetSleep]);

  useEffect(() => {
    if (isSleeping) {
      document.body.classList.add('chat-sleeping');
    } else {
      document.body.classList.remove('chat-sleeping');
    }
    return () => {
      document.body.classList.remove('chat-sleeping');
    };
  }, [isSleeping]);

  useEffect(() => {
    if (isChatPanelOpen) {
      document.body.classList.add('mobile-chat-open');
    } else {
      document.body.classList.remove('mobile-chat-open');
    }
    return () => {
      document.body.classList.remove('mobile-chat-open');
    };
  }, [isChatPanelOpen]);

  const handleSend = async () => {
    const message = textInput.trim();
    if (!message) return;
    setTextInput('');
    await sendTextMessage(message);
  };

  const allEntries = [...transcripts, ...(showToolCalls ? toolActivity : [])];
  allEntries.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  const visibleTranscripts = allEntries.filter((t) => {
    if (t.participant === 'tool') return true;
    return t.isFinal || t.isAgent;
  });

  const lastEntry = visibleTranscripts[visibleTranscripts.length - 1];
  const isThinking =
    agentState === 'thinking' && lastEntry?.participant !== 'agent';

  useEffect(() => {
    if (!isChatPanelOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('[data-no-chat-close]')) return;
      toggleChatPanel();
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [isChatPanelOpen, toggleChatPanel]);

  return (
    <>
    <div
      ref={panelRef}
      className={`fixed telelabor-panel top-16 md:top-20 h-[calc(100dvh-4rem)] md:h-[calc(100dvh-5rem)] z-50 flex flex-col
        border-l border-cyan-800/50
        transition-[right,opacity] duration-500 ease-out
        max-md:left-0 max-md:right-0 max-md:w-full
      `}
      style={{
        width: 'var(--glass-chat-width)',
        maxWidth: '100vw',
        right: isChatPanelOpen ? '0' : 'calc(-1 * var(--glass-chat-width))',
        opacity: isChatPanelOpen ? 1 : 0,
        pointerEvents: isChatPanelOpen ? 'auto' : 'none',
        boxShadow: '0px 4px 15px 0px rgba(0, 14, 18, 0.80)',
      }}
    >
      {/* Chat messages area */}
      <div className="chat-messages-container flex-1 px-4 pt-4 pb-4 flex flex-col gap-5 overflow-y-auto">
        {transcripts.length === 0 && isConnected && (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm font-body text-white/30">
              Conversation will appear here...
            </p>
          </div>
        )}

        {visibleTranscripts.map((t, i) => {
          if (t.participant === 'tool') {
            let toolParams: Record<string, unknown> = {};
            let source: string | undefined;
            try {
              const parsed = JSON.parse(t.text);
              source = parsed._source;
              const { _source: _, ...rest } = parsed;
              toolParams = rest;
            } catch {
              toolParams = { raw: t.text };
            }
            return (
              <ToolCallIndicator
                key={t.id}
                toolName={t.participantName}
                parameters={toolParams}
                timestamp={t.timestamp}
                source={source as 'speak-llm' | 'show-llm' | undefined}
              />
            );
          }

          if (t.participant === 'agent') {
            return (
              <div
                key={t.id}
                className="animate-chat-bubble-enter self-stretch inline-flex justify-start items-start gap-3.5"
                style={{ animationDelay: `${Math.min(i * 0.05, 0.3)}s` }}
              >
                {/* Avatar icon */}
                <div className="w-6 h-6 shrink-0 overflow-hidden">
                  <img
                    src={typeof avatarMessageIcon === 'string' ? avatarMessageIcon : avatarMessageIcon.src}
                    alt=""
                    className="w-6 h-6 object-contain"
                  />
                </div>

                {/* Message + feedback */}
                <div className="flex-1 inline-flex flex-col justify-start items-start gap-3.5">
                  {/* Agent bubble */}
                  <div className="self-stretch justify-center text-white text-base font-normal leading-6">
                    {t.text}
                  </div>

                  {/* Thumbs feedback */}
                  <div className="inline-flex justify-start items-center gap-4">
                    <button
                      className="text-white/30 hover:text-white/70 transition-colors"
                      title="Helpful"
                    >
                      <ThumbsUp className="w-4 h-4" />
                    </button>
                    <button
                      className="text-white/30 hover:text-white/70 transition-colors"
                      title="Not helpful"
                    >
                      <ThumbsDown className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          // User message
          return (
            <div
              key={t.id}
              className="animate-chat-bubble-enter self-stretch inline-flex justify-end items-start gap-3.5"
              style={{ animationDelay: `${Math.min(i * 0.05, 0.3)}s` }}
            >
              {/* Message text */}
              <div className="flex-1 inline-flex flex-col justify-start items-end">
                <div className="text-right justify-center text-white text-base font-normal leading-6">
                  {t.text}
                </div>
              </div>

              {/* User icon */}
              <div className="w-6 h-6 shrink-0 overflow-hidden">
                <img
                  src={typeof userMessageIcon === 'string' ? userMessageIcon : userMessageIcon.src}
                  alt=""
                  className="w-6 h-6 object-contain"
                />
              </div>
            </div>
          );
        })}

        {/* Typing indicator */}
        {isThinking && (
          <div className="animate-chat-bubble-enter self-stretch inline-flex justify-start items-start gap-3.5">
            <div className="w-6 h-6 shrink-0 overflow-hidden">
              <img
                src={typeof avatarMessageIcon === 'string' ? avatarMessageIcon : avatarMessageIcon.src}
                alt=""
                className="w-6 h-6 object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5 py-1">
              <span className="typing-dot w-2 h-2 rounded-full bg-white inline-block" />
              <span className="typing-dot w-2 h-2 rounded-full bg-white inline-block" />
              <span className="typing-dot w-2 h-2 rounded-full bg-white inline-block" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Text input area */}
      <div className="shrink-0 flex items-center gap-2 px-4 py-3 border-t border-white/20">
        <input
          ref={inputRef}
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          onFocus={resetSleep}
          placeholder="Speak or Type your questions...."
          className="flex-1 min-w-0 bg-transparent text-white text-sm placeholder:text-white/40 focus:outline-none font-body"
          disabled={!isConnected}
        />
        <button
          onClick={handleSend}
          disabled={!isConnected || textInput.trim().length === 0}
          className="w-8 h-8 bg-[#bd4257] outline outline-1 outline-offset-[-1px] outline-white/0 backdrop-blur-[2px] inline-flex justify-center items-center hover:bg-[#d63d4a] transition-colors disabled:opacity-30 disabled:hover:bg-[#bd4257] shrink-0"
        >
          <div className="w-6 h-6 relative overflow-hidden">
            <img src={assetPath('/images/chat/send.png')} alt="Send" className="w-5 h-5 left-[1.55px] top-[2.27px] absolute object-contain" />
          </div>
        </button>
      </div>
    </div>
    </>
  );
}
