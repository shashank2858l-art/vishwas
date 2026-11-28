"use client";

import { useState, useCallback, useRef, useEffect } from "react";

interface SpeechRecognitionState {
  transcript: string;
  interimTranscript: string;
  isListening: boolean;
  isSupported: boolean;
  error: string | null;
}

interface UseSpeechRecognitionReturn extends SpeechRecognitionState {
  startListening: () => void;
  stopListening: () => void;
  resetTranscript: () => void;
}

export function useSpeechRecognition(lang: string = "en-IN"): UseSpeechRecognitionReturn {
  const [state, setState] = useState<SpeechRecognitionState>({
    transcript: "",
    interimTranscript: "",
    isListening: false,
    isSupported: false,
    error: null,
  });

  const recognitionRef = useRef<SpeechRecognition | null>(null);

  useEffect(() => {
    const SpeechRecognition =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    const timer = setTimeout(() => {
      setState((prev) => ({ ...prev, isSupported: !!SpeechRecognition }));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const startListening = useCallback(() => {
    const SpeechRecognition =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      setState((prev) => ({
        ...prev,
        isListening: false,
        error: "Voice recognition is not supported in this browser. Please switch to Type Text or open Chrome/Edge.",
      }));
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = lang;

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = "";
        let final = "";
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            final += result[0].transcript + " ";
          } else {
            interim += result[0].transcript;
          }
        }
        setState((prev) => ({
          ...prev,
          transcript: prev.transcript + final,
          interimTranscript: interim,
        }));
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        const message =
          event.error === "not-allowed"
            ? "Microphone permission was denied. Allow microphone access or switch to Type Text."
            : `Speech recognition error: ${event.error}`;
        setState((prev) => ({
          ...prev,
          error: message,
          isListening: false,
        }));
      };

      recognition.onend = () => {
        setState((prev) => ({ ...prev, isListening: false }));
      };

      recognition.start();
      recognitionRef.current = recognition;
      setState((prev) => ({
        ...prev,
        isListening: true,
        error: null,
      }));
    } catch {
      setState((prev) => ({
        ...prev,
        isListening: false,
        error: "Could not start voice recognition. Please switch to Type Text.",
      }));
    }
  }, [lang]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setState((prev) => ({
      ...prev,
      isListening: false,
      transcript: prev.interimTranscript
        ? prev.transcript + prev.interimTranscript + " "
        : prev.transcript,
      interimTranscript: "",
    }));
  }, []);

  const resetTranscript = useCallback(() => {
    setState((prev) => ({
      ...prev,
      transcript: "",
      interimTranscript: "",
      error: null,
    }));
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) recognitionRef.current.stop();
    };
  }, []);

  return {
    ...state,
    startListening,
    stopListening,
    resetTranscript,
  };
}
