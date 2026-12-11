import { describe, expect, it } from 'vitest';
import { PROACTIVE_CHAT_FREQUENCIES, PROACTIVE_TIMING, ProactiveChat, type ProactiveChatFrequency } from '../src/proactive-chat.ts';

const minute = 60_000;

describe('proactive chat frequency', () => {
  it.each(PROACTIVE_CHAT_FREQUENCIES)('%s waits for quiet and spaces out even silent attempts', (frequency) => {
    const chat = new ProactiveChat(() => frequency);
    const { quietMinutes, cooldownMinutes } = PROACTIVE_TIMING[frequency];
    const quiet = quietMinutes * minute;
    chat.userMessageDelivered(true);
    expect(chat.conversationQuiet(0, true)).toBe(false);
    expect(chat.conversationQuiet(quiet - 1, true)).toBe(false);
    expect(chat.conversationQuiet(quiet, true)).toBe(true);
    const offer = chat.offer(quiet)!;
    expect(chat.render(offer, quiet, true)).toBe(true);
    chat.opportunitySettled(true);
    chat.endTurn();
    expect(chat.offer(quiet + cooldownMinutes * minute - 1)).toBeNull();
    expect(chat.offer(quiet + cooldownMinutes * minute)).not.toBeNull();
  });

  it('uses time already spent waiting when the frequency changes', () => {
    let frequency: ProactiveChatFrequency = 'low';
    const chat = new ProactiveChat(() => frequency);
    chat.userMessageDelivered(true);
    chat.conversationQuiet(0, true);
    const now = PROACTIVE_TIMING.high.quietMinutes * minute;
    expect(chat.conversationQuiet(now, true)).toBe(false);
    frequency = 'high';
    expect(chat.conversationQuiet(now, true)).toBe(true);
    const offer = chat.offer(now)!;
    chat.render(offer, now, true);
    chat.opportunitySettled(true);
    chat.spoke(now);
    chat.endTurn();
    frequency = 'low';
    const next = now + PROACTIVE_TIMING.high.cooldownMinutes * minute;
    expect(chat.offer(next)).toBeNull();
    frequency = 'high';
    expect(chat.offer(next)).not.toBeNull();
  });
});
