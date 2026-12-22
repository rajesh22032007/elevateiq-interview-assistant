import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateSpeakingSeconds(wordCount: number): number {
  // Typical interview pacing ~135 words/min
  return Math.round((wordCount / 135) * 60);
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

export function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function scoreColorClass(score: number | null): string {
  if (score === null) return 'text-slate-500';
  if (score >= 82) return 'text-emerald-700';
  if (score >= 65) return 'text-indigo-700';
  if (score >= 50) return 'text-amber-700';
  return 'text-rose-700';
}

export function scoreBarBg(scoreFiveScale: number): string {
  if (scoreFiveScale >= 4.2) return 'bg-emerald-500';
  if (scoreFiveScale >= 3.3) return 'bg-indigo-600';
  if (scoreFiveScale >= 2.5) return 'bg-amber-500';
  return 'bg-rose-500';
}

export function getInitials(name: string): string {
  return name
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('');
}
