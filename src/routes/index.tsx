import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { GlobeHeroVisual } from "@/components/landing/GlobeHeroVisual";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Salma Trading — Company" },
      {
        name: "description",
        content: "Salma Trading Company — Grow Together, Trade Better.",
      },
      { property: "og:title", content: "Salma Trading — Company" },
      {
        property: "og:description",
        content: "Salma Trading Company — Grow Together, Trade Better.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

const HERO_TYPING_PHRASES = [
  "Grow Together, Trade Better",
  "Salma Trading Company",
] as const;

/**
 * Continuous typewriter loop that types, pauses, deletes, and cycles through phrases.
 */
function useTypewriter(
  phrases: readonly string[],
  typingSpeedMs = 70,
  deletingSpeedMs = 38,
  pauseAfterTypeMs = 2000,
): string {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [displayed, setDisplayed] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (phrases.length === 0) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setDisplayed(phrases[0] ?? "");
      return;
    }

    const currentPhrase = phrases[phraseIndex % phrases.length] ?? "";

    if (!isDeleting && displayed === currentPhrase) {
      const pauseTimer = window.setTimeout(() => setIsDeleting(true), pauseAfterTypeMs);
      return () => window.clearTimeout(pauseTimer);
    }

    if (isDeleting && displayed === "") {
      setIsDeleting(false);
      setPhraseIndex((prev) => (prev + 1) % phrases.length);
      return;
    }

    const stepDelay = isDeleting ? deletingSpeedMs : typingSpeedMs;
    const stepTimer = window.setTimeout(() => {
      setDisplayed((prev) =>
        isDeleting
          ? currentPhrase.slice(0, Math.max(0, prev.length - 1))
          : currentPhrase.slice(0, prev.length + 1),
      );
    }, stepDelay);

    return () => window.clearTimeout(stepTimer);
  }, [displayed, isDeleting, phraseIndex, phrases, typingSpeedMs, deletingSpeedMs, pauseAfterTypeMs]);

  return displayed;
}

function HomePage() {
  const navigate = useNavigate();
  const typedTagline = useTypewriter(HERO_TYPING_PHRASES);

  return (
    <GlobeHeroVisual
      typedTagline={typedTagline}
      onAdminClick={() => {
        void navigate({ to: "/admin" });
      }}
    />
  );
}
