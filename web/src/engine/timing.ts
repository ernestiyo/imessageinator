/** Every duration and speed, in seconds unless noted. Playback speed scales the whole result. */
export const TIMING = {
  /** Quiet time before the first event in Type & send. */
  lead: 0.7,
  /** Natural gap between one message settling and the next event. */
  betweenMessages: 0.45,

  incoming: { typingBase: 1.2, typingPerChar: 0.04, typingMax: 4, afterArrive: 0.35 },

  typing: {
    /** Average gap between characters. With the slow-downs below this lands near 9 per second. */
    interval: 0.1,
    jitter: 0.4,
    afterSpace: 1.25,
    afterPunctuation: 1.6,
    hesitationChance: 0.08,
    hesitation: [0.16, 0.34] as const,
    /** Extra keys such as shift and 123. */
    modifier: 0.11,
    popup: 0.095,
    emojiSwitch: 0.42,
    emojiPick: 0.4,
    fieldTap: 0.16,
    keyboardSlide: 0.32,
    afterKeyboard: 0.28,
    beforeSend: 0.38,
    afterSend: 0.35,
    keyboardHideDelay: 0.35,
    betweenOwn: 0.5,
  },

  move: 0.38,
  sendFlight: 0.42,
  receivePop: 0.34,
  typingPop: 0.26,
  delivered: 0.7,
  photoSend: 0.6,
  reactionDelay: 0.8,
  reactionPop: 0.32,
  reactionAfter: 0.5,

  scroll: { holdTop: 1, speed: 150, ease: 0.5, holdQr: 0.8, holdFits: 2 },

  qr: {
    pause: 0.8, tap: 0.14, viewerOpen: 0.35, holdViewer: 0.6, longPress: 0.8, highlightAt: 0.45,
    menuOpen: 0.3, holdMenu: 0.6, menuTap: 0.16, safariOpen: 0.35, bringIntoView: 0.5,
  },
  endHoldDefault: 1.5,
} as const;

/** Frame rates for the video. 60 matches a real iPhone screen recording; 30 is there for slow devices. */
export const FRAME_RATES = [60, 30] as const;
export type FrameRate = (typeof FRAME_RATES)[number];
export const DEFAULT_FPS: FrameRate = 60;
/** Timeline lengths are whole steps of this, so they are a whole number of frames at every rate. */
export const TIME_GRID = 1 / 30;
