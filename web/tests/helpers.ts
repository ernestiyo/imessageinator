import { makeMessage, makeParticipant, sampleProject } from '../src/model/defaults';
import type { Message, Project } from '../src/model/types';

/** A one-to-one chat with a fixed seed. Lines starting with ">" are ours. */
export function chat(lines: (string | Partial<Message>)[], patch: Partial<Project> = {}): Project {
  const contact = makeParticipant('Maya', 'maya');
  return {
    ...sampleProject(),
    seed: 42,
    participants: [contact],
    messages: lines.map((line, i) => {
      if (typeof line !== 'string') return makeMessage({ from: 'maya', id: `m${i}`, ...line });
      const mine = line.startsWith('>');
      return makeMessage({ id: `m${i}`, from: mine ? 'me' : 'maya', text: mine ? line.slice(1).trim() : line });
    }),
    ...patch,
  };
}
export const QR: Partial<Message> = { kind: 'qr', qrLink: 'https://birthdaywishbox.com/g/demo' };
export const long = (n: number): string[] => Array.from({ length: n }, (_, i) => `${i % 2 ? '> ' : ''}message number ${i + 1} in a chat that goes on for a while`);
