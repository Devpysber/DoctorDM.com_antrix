import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { loadEnv } from '../common/config/env';

/** What the AI sees about a prospect: listing-level facts only, never patient details or notes. */
export type AiCandidate = {
  id: string;
  name: string;
  type: string;
  city: string | null;
  score: number;
  reasons: string[];
  stage: string;
  lastOutcome: string | null;
  daysSinceContact: number | null;
  leads30: number;
  views30: number;
  claimed: boolean;
};

export type AiPick = { id: string; why: string; opener: string };

const picksSchema = z.object({
  picks: z
    .array(
      z.object({
        id: z.string(),
        why: z.string().min(3).max(400),
        opener: z.string().max(400).default(''),
      }),
    )
    .max(10),
});

/**
 * Optional AI for the sales team, through any OpenAI-compatible chat API (Groq, OpenRouter,
 * Together, a self-hosted Ollama with an open-source model…). Configured with AI_API_BASE_URL,
 * AI_API_KEY and AI_MODEL; without them every method returns null and callers fall back to the
 * rule-based scoring and templates.
 *
 * Privacy: prompts carry listing names, cities and aggregate counts only. Patient names,
 * numbers, enquiry text and salespeople's notes are never sent to the AI provider.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  get configured(): boolean {
    const env = loadEnv();
    return Boolean(env.AI_API_BASE_URL && env.AI_API_KEY);
  }

  /** Pick the best `n` calls from the candidates, with a reason and an opening line each. */
  async pickNextCalls(candidates: AiCandidate[], n: number): Promise<AiPick[] | null> {
    if (!this.configured || candidates.length === 0) return null;
    const prompt = [
      `You help a sales executive at DoctorDM, an Indian healthcare directory, decide whom to call next.`,
      `DoctorDM invites hospitals, clinics and doctors to claim their free profile and later upgrade to the Pro software plan.`,
      `The strongest reason to call is that patients already enquired about the listing on DoctorDM; follow-ups that are due come first; avoid people who said no or were called very recently.`,
      `Choose the ${n} best calls from the candidates below. For each, give "why" (one short sentence a salesperson can act on, quoting the numbers) and "opener" (the first sentence to say on the call, in simple English, no promises about search ranking).`,
      `Reply with JSON only: {"picks":[{"id":"…","why":"…","opener":"…"}]}`,
      `Candidates:`,
      JSON.stringify(candidates),
    ].join('\n');
    const out = await this.chat(prompt, 700);
    if (!out) return null;
    const parsed = picksSchema.safeParse(extractJson(out));
    if (!parsed.success) {
      this.logger.warn('AI reply was not in the expected format; using rule-based picks');
      return null;
    }
    const ids = new Set(candidates.map((c) => c.id));
    const seen = new Set<string>();
    const picks = parsed.data.picks.filter(
      (p) => ids.has(p.id) && !seen.has(p.id) && seen.add(p.id),
    );
    return picks.length ? picks.slice(0, n) : null;
  }

  /** Rewrite a factual outreach message so it reads naturally. Facts must not change. */
  async polishMessage(draft: string, channel: 'whatsapp' | 'email'): Promise<string | null> {
    if (!this.configured) return null;
    const out = await this.chat(
      [
        `Rewrite this ${channel === 'whatsapp' ? 'WhatsApp message' : 'email'} from DoctorDM's sales team to a healthcare provider in India so it is warm, short and professional.`,
        `Keep every number, name and link exactly as written. Do not add claims, prices, discounts or promises about search ranking. ${channel === 'whatsapp' ? 'At most 600 characters.' : 'At most 1200 characters.'}`,
        `Reply with the message text only.`,
        ``,
        draft,
      ].join('\n'),
      400,
    );
    const text = out?.trim();
    // Reject replies that dropped a link from the draft.
    const links = draft.match(/https?:\/\/\S+/g) ?? [];
    if (!text || text.length > 1500 || links.some((l) => !text.includes(l))) return null;
    return text;
  }

  private async chat(prompt: string, maxTokens: number): Promise<string | null> {
    const env = loadEnv();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const res = await fetch(`${env.AI_API_BASE_URL!.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.AI_API_KEY}` },
        body: JSON.stringify({
          model: env.AI_MODEL,
          temperature: 0.2,
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (!res.ok) {
        this.logger.warn(`AI request failed with HTTP ${res.status}`);
        return null;
      }
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return body.choices?.[0]?.message?.content ?? null;
    } catch (e) {
      this.logger.warn(`AI request failed: ${(e as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The first JSON object in a reply (models sometimes wrap it in prose or ``` fences). */
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}
