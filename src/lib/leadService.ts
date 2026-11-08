import 'server-only';
import { analyzeRoof, computeEstimate } from './calc';
import { listAvailableProviders } from './db';
import { matchProviders } from './matching';
import type { Answers } from './types';

/** Berechnet Dachanalyse, Wirtschaftlichkeit und passende Anbieter aus bereinigten Antworten. */
export function evaluate(answers: Answers) {
  const analysis = answers.wants.pv && answers.faces.length ? analyzeRoof(answers.faces, answers.roofShape, answers.obstacles) : null;
  const estimate = analysis ? computeEstimate(answers, analysis) : null;
  const emptyAnalysis = { perFormat: [], best: { format: 'standard' as const, modules: 0, kWp: 0 }, usableAreaM2: 0 };
  const matches = matchProviders(answers, analysis ?? emptyAnalysis, listAvailableProviders());
  return { analysis, estimate, matches };
}
