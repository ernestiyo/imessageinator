/** The playbook for slideshows. The check list and the instructions for Claude both read it, so they always agree. */
export const RULES = {
  /** Cover included. */
  minSlides: 6,
  maxSlides: 8,
  coverWords: 8,
  slideWords: 10,
  /** On all slides that one viewer sees: one cover and the body. */
  totalWords: 50,
  /** The first place where BirthdayWishBox may show. The cover is slide 1. */
  appFrom: 5,
} as const;

/** Phrases that tell viewers BirthdayWishBox is ours. The first few are the ones suggested to writers. */
export const DISCLOSURES = [
  'I made', 'I built', 'my site', 'full disclosure', 'this one’s ours', 'made with BirthdayWishBox',
  'we made', 'we built', 'our site', 'this one is ours', 'my app', 'our app',
] as const;

const plain = (text: string) => text.toLowerCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ');
export const discloses = (text: string): boolean => {
  const words = ` ${plain(text).replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/ +/g, ' ')} `;
  return DISCLOSURES.some((phrase) => words.includes(` ${plain(phrase)} `));
};

/** Words as a reader counts them. A lone emoji or dash is none. */
export const wordCount = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
