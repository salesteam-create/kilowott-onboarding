import Anthropic from '@anthropic-ai/sdk';
import { ACCESS_ITEMS, MODULES } from '../shared/catalog.js';

export const AI_MODEL = 'claude-opus-5-5';

const str = { type: 'string' };
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'clientName', 'projectName', 'engagement', 'currency', 'totalFee', 'modules', 'scope', 'timeline', 'milestones', 'thirdPartyCosts', 'aiCosts', 'access', 'customAccess', 'clientQuestions', 'internalNotes', 'contractFlags'],
  properties: {
    summary: { type: 'string', description: 'Internal 2 to 4 sentence summary of the deal for the Kilowott team.' },
    clientName: str,
    projectName: { type: 'string', description: 'Short project name, e.g. "Shopify rebuild + SEO".' },
    engagement: { type: 'string', enum: ['project', 'retainer'] },
    currency: { type: 'string', description: 'ISO currency code, e.g. USD, EUR, GBP, INR.' },
    totalFee: { type: 'string', description: 'Total project fee (or monthly fee for retainers) as digits only, no symbols. Empty string if not stated.' },
    modules: { type: 'array', items: { type: 'string', enum: MODULES.map((m) => m.id) } },
    scope: { type: 'array', items: str, description: 'Scope of work as short client-facing bullet points.' },
    timeline: str,
    milestones: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['name', 'percent', 'trigger'], properties: { name: str, percent: { type: 'string', description: 'Percentage as digits, or empty string.' }, trigger: { type: 'string', description: 'When it is invoiced.' } } },
    },
    thirdPartyCosts: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['name', 'purpose', 'amount', 'cycle', 'reason'],
        properties: { name: str, purpose: str, amount: { type: 'string', description: 'Digits only if stated in the proposal, otherwise empty string. Never invent prices.' }, cycle: { type: 'string', enum: ['monthly', 'annual', 'one-time', 'usage-based'] }, reason: { type: 'string', description: 'Why this is needed, for the team.' } },
      },
    },
    aiCosts: {
      type: 'object', additionalProperties: false, required: ['needed', 'lines', 'suggestedCap'],
      properties: {
        needed: { type: 'boolean' },
        lines: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['tool', 'useCase', 'low', 'expected', 'high'], properties: { tool: str, useCase: str, low: str, expected: str, high: str } } },
        suggestedCap: { type: 'string', description: 'Monthly cap as digits only, or empty string.' },
      },
    },
    access: {
      type: 'array',
      description: 'Access items from the catalogue that this engagement needs.',
      items: { type: 'object', additionalProperties: false, required: ['id', 'reason'], properties: { id: { type: 'string', enum: ACCESS_ITEMS.map((a) => a.id) }, reason: str } },
    },
    customAccess: {
      type: 'array',
      description: 'Accesses needed that are NOT in the catalogue (e.g. a specific ERP, booking system, helpdesk).',
      items: { type: 'object', additionalProperties: false, required: ['label', 'reason', 'steps'], properties: { label: str, reason: str, steps: { type: 'array', items: str } } },
    },
    clientQuestions: { type: 'array', items: str, description: 'Specific questions to ask the client to remove ambiguity before kickoff.' },
    internalNotes: { type: 'array', items: str, description: 'Risks, dependencies or watch-outs for the Kilowott team.' },
    contractFlags: { type: 'array', items: str, description: 'Points where the proposal suggests the standard contract terms should be adjusted.' },
  },
};

const SYSTEM = `You help Kilowott, a digital agency, set up client onboarding from a signed or sent proposal.
Read the proposal and extract what the onboarding needs. Be accurate and conservative:
- Only use facts from the proposal for fees, prices, dates and scope. If something is not stated, leave it empty rather than guessing.
- Pick service modules that match the work: ${MODULES.map((m) => `${m.id} (${m.label})`).join(', ')}.
- Recommend only the accesses the work actually needs, with a one-line reason each. Prefer catalogue items; use customAccess for anything else.
- AI costs: if the proposal includes AI tools, AI token usage or AI-assisted production, set needed=true and list the tools with monthly low/expected/high estimates only where the proposal gives figures; otherwise leave the numbers empty.
- Write scope bullets and questions in plain, professional English that can be shown to a client. Do not use em dashes.
- Client questions should be specific and practical (missing info, decisions, dependencies), not generic.`;

export function makeClient(apiKey, env) {
  return new Anthropic({ apiKey, ...(env.ANTHROPIC_BASE_URL ? { baseURL: env.ANTHROPIC_BASE_URL } : {}) });
}

export async function testKey(apiKey, env) {
  const client = makeClient(apiKey, env);
  await client.models.retrieve(AI_MODEL);
  return true;
}

export async function analyzeProposal({ apiKey, env, text, pdfBase64, fileName, hints }) {
  const client = makeClient(apiKey, env);
  const content = [];
  if (pdfBase64) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 }, title: fileName || 'Proposal' });
  let prompt = 'Analyse this proposal and prepare the onboarding.';
  if (text) prompt += `\n\n<proposal>\n${text}\n</proposal>`;
  if (hints && Object.values(hints).some(Boolean)) prompt += `\n\nKnown details from the team: ${JSON.stringify(hints)}`;
  content.push({ type: 'text', text: prompt });

  let response;
  try {
    response = await client.beta.messages.create({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AiError('The Claude API key was rejected. Check it in your profile or agency settings.', 400);
    if (err instanceof Anthropic.RateLimitError) throw new AiError('Claude is rate limited right now. Try again in a minute.', 429);
    if (err instanceof Anthropic.BadRequestError) throw new AiError(`Claude could not process this input: ${err.message}`, 400);
    if (err instanceof Anthropic.APIError) throw new AiError(`Claude API error (${err.status}).`, 502);
    throw new AiError('Could not reach Claude. Try again.', 502);
  }
  if (response.stop_reason === 'refusal') throw new AiError('Claude declined to analyse this document.', 422);
  if (response.stop_reason === 'max_tokens') throw new AiError('The proposal was too long to analyse in one go. Try pasting the key sections only.', 422);
  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock) throw new AiError('Claude returned no result.', 502);
  let parsed;
  try { parsed = JSON.parse(textBlock.text); } catch { throw new AiError('Claude returned an unreadable result. Try again.', 502); }
  // Defensive filtering, in case of unexpected values.
  const ids = new Set(ACCESS_ITEMS.map((a) => a.id));
  parsed.access = (parsed.access || []).filter((a) => ids.has(a.id));
  parsed.modules = (parsed.modules || []).filter((m) => MODULES.some((x) => x.id === m));
  return { result: parsed, model: response.model, usage: response.usage };
}

export class AiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
