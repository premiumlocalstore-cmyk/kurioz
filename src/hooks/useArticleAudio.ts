import { useCallback, useEffect, useRef, useState } from 'react';
import type { CuratedArticle } from '../data/curatedArticles';

export type PlaybackSpeed = 1 | 1.25 | 1.5;

export interface AudioPlayerState {
  article: CuratedArticle | null;
  isPlaying: boolean;
  isPaused: boolean;
  speed: PlaybackSpeed;
  currentChunkIndex: number;
  totalChunks: number;
  supported: boolean;
}

function sanitizeForSpeech(text: string): string {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gi, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/^#{1,4}\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSpeechChunks(article: CuratedArticle): string[] {
  const title = sanitizeForSpeech(article.title);
  const bodyChunks = (article.paragraphs || [])
    .map((p) => sanitizeForSpeech(p))
    .filter((p) => p.length > 0);
  return [title ? `${title}.` : '', ...bodyChunks].filter(Boolean);
}

export function useArticleAudio(onPlayStart?: (articleId: string) => void) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [article, setArticle] = useState<CuratedArticle | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [currentChunkIndex, setCurrentChunkIndex] = useState(0);
  const [totalChunks, setTotalChunks] = useState(0);

  const chunksRef = useRef<string[]>([]);
  const speedRef = useRef<PlaybackSpeed>(1);
  const activeRunIdRef = useRef(0);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const cancelSpeech = useCallback(() => {
    activeRunIdRef.current += 1;
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synth cancel errors
      }
    }
  }, [supported]);

  const speakChunkAt = useCallback(
    (index: number, runId: number) => {
      if (!supported || runId !== activeRunIdRef.current) return;
      const list = chunksRef.current;
      if (index >= list.length) {
        setIsPlaying(false);
        setIsPaused(false);
        setCurrentChunkIndex(list.length);
        return;
      }

      setCurrentChunkIndex(index);
      const utterance = new SpeechSynthesisUtterance(list[index]);
      utterance.lang = 'id-ID';
      utterance.rate = speedRef.current;

      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find((v) => v.lang.toLowerCase().startsWith('id'));
      if (idVoice) {
        utterance.voice = idVoice;
      }

      utterance.onend = () => {
        if (runId !== activeRunIdRef.current) return;
        speakChunkAt(index + 1, runId);
      };

      utterance.onerror = () => {
        if (runId !== activeRunIdRef.current) return;
        setIsPlaying(false);
        setIsPaused(false);
      };

      window.speechSynthesis.speak(utterance);
    },
    [supported]
  );

  const playArticle = useCallback(
    (target: CuratedArticle) => {
      if (!supported) return;
      cancelSpeech();
      const chunks = buildSpeechChunks(target);
      chunksRef.current = chunks;
      setArticle(target);
      setTotalChunks(chunks.length);
      setIsPlaying(true);
      setIsPaused(false);
      const runId = activeRunIdRef.current;
      onPlayStart?.(target.id);
      speakChunkAt(0, runId);
    },
    [supported, cancelSpeech, speakChunkAt, onPlayStart]
  );

  const togglePause = useCallback(() => {
    if (!supported || !article) return;
    if (isPlaying && !isPaused) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    } else if (isPlaying && isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      // Restart from beginning if already finished
      playArticle(article);
    }
  }, [supported, article, isPlaying, isPaused, playArticle]);

  const cycleSpeed = useCallback(() => {
    const next: PlaybackSpeed = speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : 1;
    setSpeed(next);
    speedRef.current = next;
    if (supported && article && isPlaying) {
      const resumeIdx = Math.min(currentChunkIndex, Math.max(0, chunksRef.current.length - 1));
      cancelSpeech();
      setIsPlaying(true);
      setIsPaused(false);
      speakChunkAt(resumeIdx, activeRunIdRef.current);
    }
  }, [speed, supported, article, isPlaying, currentChunkIndex, cancelSpeech, speakChunkAt]);

  const stop = useCallback(() => {
    cancelSpeech();
    setArticle(null);
    setIsPlaying(false);
    setIsPaused(false);
    setCurrentChunkIndex(0);
    setTotalChunks(0);
  }, [cancelSpeech]);

  useEffect(() => {
    return () => {
      if (supported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [supported]);

  return {
    state: {
      article,
      isPlaying,
      isPaused,
      speed,
      currentChunkIndex,
      totalChunks,
      supported,
    } satisfies AudioPlayerState,
    playArticle,
    togglePause,
    cycleSpeed,
    stop,
  };
}
