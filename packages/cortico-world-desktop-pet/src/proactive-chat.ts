/** A conversation opportunity is spent once, even when the model stays silent. */
export const CONVERSATION_OPPORTUNITY = 'desktop-pet.conversation-opportunity';
export const PROACTIVE_LINE = 'desktop-pet.proactive-line';
export const PROACTIVE_CHAT_FREQUENCIES = ['low', 'medium', 'high'] as const;
export type ProactiveChatFrequency = typeof PROACTIVE_CHAT_FREQUENCIES[number];
export const DEFAULT_PROACTIVE_FREQUENCY: ProactiveChatFrequency = 'medium';
export const PROACTIVE_TIMING = {
  low: { quietMinutes: 4, cooldownMinutes: 60 },
  medium: { quietMinutes: 2, cooldownMinutes: 20 },
  high: { quietMinutes: 1, cooldownMinutes: 5 },
} as const satisfies Record<ProactiveChatFrequency, { quietMinutes: number; cooldownMinutes: number }>;
const MINUTE_MS = 60_000;
export const CONVERSATION_QUIET_MS = PROACTIVE_TIMING[DEFAULT_PROACTIVE_FREQUENCY].quietMinutes * MINUTE_MS;
export const PROACTIVE_COOLDOWN_MS = PROACTIVE_TIMING[DEFAULT_PROACTIVE_FREQUENCY].cooldownMinutes * MINUTE_MS;
/** Keep enough history at startup for a later switch to a less frequent setting. */
export const MAX_PROACTIVE_COOLDOWN_MS = Math.max(...Object.values(PROACTIVE_TIMING).map((t) => t.cooldownMinutes)) * MINUTE_MS;
export function isProactiveChatFrequency(value: unknown): value is ProactiveChatFrequency {
  return PROACTIVE_CHAT_FREQUENCIES.some((f) => f === value);
}
export const OPPORTUNITY_TTL_MS = 60_000;

export type DesktopPresence = 'active' | 'idle' | 'locked' | 'unknown';

interface Opportunity {
  expiresAt: number;
  rendered: boolean;
}

export class ProactiveChat {
  private quietSince: number | null = null;
  private followingConversation = false;
  private opportunity: Opportunity | null = null;
  private lastContactAt = -Infinity;
  private presence: DesktopPresence = 'unknown';
  inTurn = false;

  constructor(private readonly frequency: () => ProactiveChatFrequency = () => DEFAULT_PROACTIVE_FREQUENCY) {}

  get desktopAvailable(): boolean {
    return this.presence === 'active' || this.presence === 'unknown';
  }

  get hidesStatus(): boolean {
    return this.opportunity !== null || this.inTurn;
  }

  setPresence(state: DesktopPresence): boolean {
    const returned = this.presence === 'idle' && state === 'active';
    this.presence = state;
    if (!this.desktopAvailable) this.cancel();
    return returned;
  }

  restoreContactAt(at: number): void {
    if (Number.isFinite(at)) this.lastContactAt = Math.max(this.lastContactAt, at);
  }

  userInput(): void {
    this.opportunity = null;
    this.quietSince = null;
  }

  userMessageDelivered(eligible: boolean): void {
    this.userInput();
    this.inTurn = false;
    this.followingConversation = eligible;
  }

  /** A fresh stretch of quiet is needed after a reply or another interaction. */
  conversationQuiet(now: number, ready: boolean): boolean {
    if (this.opportunity && this.opportunity.expiresAt <= now) this.opportunity = null;
    if (!this.followingConversation) return false;
    if (!ready) {
      this.quietSince = null;
      return false;
    }
    this.quietSince ??= now;
    if (now - this.quietSince < PROACTIVE_TIMING[this.frequency()].quietMinutes * MINUTE_MS) return false;
    this.followingConversation = false;
    this.quietSince = null;
    return true;
  }

  offer(now: number): Opportunity | null {
    if (this.opportunity && this.opportunity.expiresAt <= now) this.opportunity = null;
    if (this.opportunity || this.inTurn || now - this.lastContactAt < PROACTIVE_TIMING[this.frequency()].cooldownMinutes * MINUTE_MS) return null;
    this.followingConversation = false;
    this.quietSince = null;
    return this.opportunity = { expiresAt: now + OPPORTUNITY_TTL_MS, rendered: false };
  }

  render(offer: Opportunity, now: number, ready: boolean): boolean {
    if (this.opportunity !== offer) return false;
    if (!ready || offer.expiresAt <= now) {
      this.opportunity = null;
      return false;
    }
    offer.rendered = true;
    this.lastContactAt = now;
    return true;
  }

  opportunitySettled(delivered: boolean): void {
    this.inTurn = delivered;
    if (!delivered) this.opportunity = null;
  }

  canSpeak(now: number): boolean {
    return this.opportunity?.rendered === true && this.opportunity.expiresAt > now;
  }

  spoke(now: number): void {
    this.lastContactAt = now;
    this.opportunity = null;
  }

  cancel(): void {
    this.userInput();
    this.followingConversation = false;
  }

  endTurn(): void {
    if (this.inTurn) this.opportunity = null;
    this.inTurn = false;
  }
}
