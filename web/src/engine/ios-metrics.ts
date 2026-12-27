/**
 * Every iOS measurement the renderer uses. Units are points on a 402×874 pt
 * screen (iPhone 17 Pro) unless a comment says otherwise.
 *
 * Each value names its source:
 *   [HIG]   Apple Human Interface Guidelines, Typography, read 2026-12-27.
 *   [R1]    Apple iOS 26 render "Karaoke Crew" group chat, light, keyboard hidden
 *           (MacRumors, June 2025). 366.8 px wide for 402 pt, so ±0.6 pt.
 *   [R2]    Apple iOS 26 render "The Trek Trio", photo background (MacRumors, June 2025).
 *   [R3]    Apple iOS 26 render "Live Translation", keyboard open (MacRumors, June 2025).
 *   [R4]    Apple iOS 26 render "Andre", 1:1 chat with photo background (9to5Mac, July 2025).
 *   [R5]    Apple Support article 120004, iPhone 17 Pro Live Text popup, iOS 26.
 *   [R6]    Safari iOS 26 Compact layout capture (9to5Mac, June 2025).
 *   estimate, verify   A best guess. Tune it in compare mode with the captures
 *           listed in the README, then replace the comment with the capture name.
 */

export const SCREEN = {
  w: 402, // [HIG] iPhone 17 Pro, 402×874 pt at 3×
  h: 874, // [HIG]
  scale: 3, // [HIG]
} as const;
export const SCREEN_PX = { w: SCREEN.w * SCREEN.scale, h: SCREEN.h * SCREEN.scale } as const;

/* ------------------------------------------------------------------ type */

/** SF Pro tracking in points per point size. [HIG] full iOS table. */
export const SF_TRACKING: Record<number, number> = {
  6: 0.24, 7: 0.23, 8: 0.21, 9: 0.17, 10: 0.12, 11: 0.06, 12: 0, 13: -0.08, 14: -0.15,
  15: -0.23, 16: -0.31, 17: -0.43, 18: -0.44, 19: -0.45, 20: -0.45, 21: -0.36, 22: -0.26,
  23: -0.1, 24: 0.07, 25: 0.15, 26: 0.22, 27: 0.29, 28: 0.38, 29: 0.4, 30: 0.4, 31: 0.39,
  32: 0.41, 33: 0.4, 34: 0.4, 35: 0.38, 36: 0.37, 37: 0.36, 38: 0.37, 39: 0.38, 40: 0.37,
  41: 0.36, 42: 0.37, 43: 0.38, 44: 0.37, 45: 0.35, 46: 0.36, 47: 0.37, 48: 0.35, 49: 0.33,
  50: 0.34, 51: 0.35, 52: 0.33, 53: 0.31, 54: 0.32, 56: 0.3, 58: 0.28, 60: 0.26, 62: 0.24,
  64: 0.22, 66: 0.19, 68: 0.17, 70: 0.14, 72: 0.14, 76: 0.07, 80: 0, 84: 0, 88: 0, 92: 0, 96: 0,
};

/**
 * How a font needs to be spaced.
 *   hig      Apple's table above: for SF Pro Text, and for SF with optical sizes.
 *   display  The separate "SF Pro Display" files, which are drawn tighter than the table expects.
 *   none     Fonts that already space themselves: Apple's system font in some browsers, and any other font.
 */
export type TrackingMode = 'hig' | 'display' | 'none';

/** The Display files at 20 to 28 pt. Values of an earlier HIG edition; estimate, verify. Above 28 pt [HIG]. */
const DISPLAY_CUT: Record<number, number> = { 20: 0.38, 21: 0.36, 22: 0.35, 23: 0.35, 24: 0.35, 25: 0.35, 26: 0.36, 27: 0.36, 28: 0.36 };
/** The Display files standing in below 20 pt. Fitted to eight strings in [R1] and [R3], within ±0.05 pt. */
const DISPLAY_CUT_AS_TEXT = { regular: 0.57, bold: 0.37 };

export function trackingIn(mode: TrackingMode, size: number, weight: number): number {
  if (mode === 'none') return 0;
  if (mode === 'display' && size < 20) return weight >= 600 ? DISPLAY_CUT_AS_TEXT.bold : DISPLAY_CUT_AS_TEXT.regular;
  if (mode === 'display' && size <= 28) return DISPLAY_CUT[Math.round(size)]!;
  return trackingFor(size);
}

/** HIG tracking for any size: table value, or a straight line between neighbours. */
export function trackingFor(size: number): number {
  const exact = SF_TRACKING[size];
  if (exact !== undefined) return exact;
  if (size <= 6) return SF_TRACKING[6]!;
  if (size >= 96) return 0;
  const sizes = Object.keys(SF_TRACKING).map(Number).sort((a, b) => a - b);
  let lo = sizes[0]!;
  let hi = sizes[sizes.length - 1]!;
  for (const s of sizes) {
    if (s <= size) lo = s;
    if (s >= size) { hi = s; break; }
  }
  const f = (size - lo) / (hi - lo);
  return SF_TRACKING[lo]! * (1 - f) + SF_TRACKING[hi]! * f;
}

export const TYPE = {
  /** Below this size text uses SF Pro Text, from it on SF Pro Display. [HIG] */
  displayFrom: 20,
  /** SF Pro line height, ascent and descent as a share of the size. [R1] 20.3 pt lines at 17 pt */
  lineHeight: 1.193,
  ascent: 0.952,
  descent: 0.241,
  capHeight: 0.705,
} as const;

/** Body size per Dynamic Type setting. [HIG] */
export const DYNAMIC_TYPE = {
  xSmall: 14, Small: 15, Medium: 16, Large: 17, xLarge: 19, xxLarge: 21, xxxLarge: 23,
  AX1: 28, AX2: 33, AX3: 40, AX4: 47, AX5: 53,
} as const;
export type DynamicTypeSize = keyof typeof DYNAMIC_TYPE;

/* --------------------------------------------------------------- colours */

export interface Palette {
  page: string; text: string; secondary: string; tertiary: string;
  received: string; receivedOnPhoto: string; receivedText: string; receivedTextOnPhoto: string;
  sentBlue: [string, string]; sentGreen: [string, string]; sentOnPhoto: string; sentText: string;
  dotLow: string; dotHigh: string;
  tint: string;
  glassFill: string; glassFillOnPhoto: string; glassEdge: string; glassEdgeOnPhoto: string; glassShadow: string;
  placeholder: string; fieldFill: string;
  keyboard: string; key: string; keyText: string; keyShadow: string; keySeparator: string; keyPopup: string;
  menuFill: string; menuText: string; menuSeparator: string; menuSecondary: string;
  viewer: string; safariPage: string;
}

export const LIGHT: Palette = {
  page: '#FFFFFF', // [R1]
  text: '#000000', // [R1]
  secondary: '#8A8A8E', // [R1] sender names and date lines
  tertiary: '#C5C5C7', // [R1] chevron in the name pill
  received: '#E9E9EB', // [R1] sampled
  receivedOnPhoto: 'rgba(233,233,235,0.86)', // estimate, verify
  receivedText: '#000000', // [R1]
  receivedTextOnPhoto: '#000000', // estimate, verify
  sentBlue: ['#64CEFF', '#0088FF'], // [R1] fitted through three samples: #49C0FF, #36ADFD, #1C9AFE
  sentGreen: ['#6BE58A', '#34C759'], // estimate, verify: same idea applied to system green
  sentOnPhoto: '#0091FF', // [R2] nearly flat on a photo background
  sentText: '#FFFFFF', // [R1]
  dotLow: '#B8B8BA', // [R1] sampled
  dotHigh: '#868688', // [R1] sampled
  tint: '#0074FF', // [R3] send button
  glassFill: 'rgba(250,250,250,0.72)', // [R1]
  glassFillOnPhoto: 'rgba(255,255,255,0.10)', // [R2]
  glassEdge: 'rgba(255,255,255,0.95)', // [R1]
  glassEdgeOnPhoto: 'rgba(255,255,255,0.78)', // [R2]
  glassShadow: 'rgba(0,0,0,0.10)', // [R1]
  placeholder: '#BEBEC0', // [R1]
  fieldFill: 'rgba(245,245,245,0.78)', // [R1]
  keyboard: '#F1F1F1', // [R3] sampled
  key: '#FFFFFF', // [R3] sampled
  keyText: '#000000', // [R3]
  keyShadow: 'rgba(0,0,0,0.03)', // [R3] barely visible
  keySeparator: '#D4D4D4', // [R3] sampled
  keyPopup: '#FFFFFF', // estimate, verify
  menuFill: 'rgba(238,240,244,0.80)', // [R5]
  menuText: '#0B0B0C', // [R5]
  menuSeparator: 'rgba(60,60,67,0.20)', // [R5]
  menuSecondary: '#55595E', // [R5]
  viewer: '#FFFFFF', // estimate, verify: viewer background with its chrome visible
  safariPage: '#FFFFFF', // [R6]
};

export const DARK: Palette = {
  page: '#000000', // estimate, verify: iOS dark systemBackground
  text: '#FFFFFF', // estimate, verify
  secondary: '#8D8D93', // estimate, verify
  tertiary: '#5A5A5F', // estimate, verify
  received: '#262629', // estimate, verify
  receivedOnPhoto: 'rgba(38,38,42,0.72)', // estimate, verify, close to [R4]
  receivedText: '#FFFFFF', // estimate, verify
  receivedTextOnPhoto: '#FFFFFF', // [R4]
  sentBlue: ['#3FB2FF', '#0A84FF'], // estimate, verify
  sentGreen: ['#4FDC73', '#30C552'], // estimate, verify
  sentOnPhoto: '#0091FF', // [R4]
  sentText: '#FFFFFF', // [R4]
  dotLow: '#5C5C61', // estimate, verify
  dotHigh: '#A4A4AA', // estimate, verify
  tint: '#0A84FF', // estimate, verify
  glassFill: 'rgba(36,36,38,0.72)', // estimate, verify
  glassFillOnPhoto: 'rgba(20,20,24,0.28)', // estimate, verify
  glassEdge: 'rgba(255,255,255,0.20)', // estimate, verify
  glassEdgeOnPhoto: 'rgba(255,255,255,0.40)', // estimate, verify
  glassShadow: 'rgba(0,0,0,0.35)', // estimate, verify
  placeholder: '#6C6C72', // estimate, verify
  fieldFill: 'rgba(30,30,32,0.78)', // estimate, verify
  keyboard: '#1D1D1F', // estimate, verify
  key: '#48484B', // estimate, verify
  keyText: '#FFFFFF', // estimate, verify
  keyShadow: 'rgba(0,0,0,0.25)', // estimate, verify
  keySeparator: '#3C3C40', // estimate, verify
  keyPopup: '#606064', // estimate, verify
  menuFill: 'rgba(44,44,48,0.82)', // estimate, verify
  menuText: '#FFFFFF', // estimate, verify
  menuSeparator: 'rgba(255,255,255,0.16)', // estimate, verify
  menuSecondary: '#A5A5AC', // estimate, verify
  viewer: '#000000', // estimate, verify
  safariPage: '#1C1C1E', // estimate, verify: Safari's blank page in dark mode
};

export const palette = (appearance: 'light' | 'dark'): Palette => (appearance === 'dark' ? DARK : LIGHT);

/* ------------------------------------------------------------ status bar */

export const STATUS = {
  centerY: 32, // [R1]
  timeCenterX: 72.5, // [R1]
  timeSize: 17, // [R1] 33.5 pt wide "9:41"
  timeWeight: 600, // [R1]
  signalX: 290, // [R1] left edge
  signalW: 19.6, // [R1]
  signalH: 12.2, // [R1]
  wifiX: 317, // [R1] left edge
  wifiW: 17.2, // [R1]
  wifiH: 12.3, // [R1]
  batteryX: 341.6, // [R1] left edge
  batteryW: 25, // [R1] body without the cap
  batteryH: 13, // [R1]
  batteryRadius: 4.2, // [R1]
  chargingGreen: '#34C759', // [R6] charging state
  lowRed: '#FF3B30', // estimate, verify
  lowLevel: 20, // iOS turns the battery red at 20 %; estimate, verify
  breadcrumbY: 52, // estimate, verify: "◀ Messages" under the time after a link opens another app
  breadcrumbSize: 12, // estimate, verify
  breadcrumbX: 34, // estimate, verify
} as const;

export const ISLAND = {
  w: 126, // [R1]
  h: 36.8, // [R1]
  y: 14, // [R1]
} as const;

/* ---------------------------------------------------------------- header */

export const HEADER = {
  buttonSize: 44, // [R1] [R2]
  buttonMargin: 16, // [R1] [R2]
  buttonCenterY: 84, // [R1] [R2]
  avatarSize: 60, // [R1] [R2] [R4]
  avatarTop: 62, // [R1]
  pillTop: 117, // [R1]
  pillH: 32, // [R1] [R4]
  pillPadLeft: 12.5, // [R1]
  pillPadRight: 10, // [R1]
  pillChevronGap: 7, // [R1]
  nameSize: 17, // [R1] "Karaoke Crew" is 112 pt wide
  nameWeight: 600, // [R1]
  maxNameWidth: 190, // estimate, verify
  unreadSize: 17, // estimate, verify
  unreadGap: 6, // estimate, verify: chevron to unread count
  unreadPad: 14, // estimate, verify
  /** Content fades and blurs under the header down to here. [R1] */
  fadeBottom: 150,
} as const;

/* ---------------------------------------------------------- conversation */

export const CHAT = {
  top: 160, // estimate, verify: first line of a short chat starts below the name pill
  bottomGap: 16, // [R2] last bubble to the input bar
  edge: 15, // [R1] bubble to the screen edge
  groupEdge: 51.6, // [R1] received bubble left edge when avatars show
  avatarX: 14.2, // [R1]
  avatarSize: 30, // [R1]
  padX: 14.2, // [R1]
  padY: 10, // [R1] 40.3 pt single-line bubble
  radius: 20, // [R1]
  maxWidth: 283, // [R4] widest bubble 281.5 pt; next words that wrapped needed 286 pt or more
  maxWidthGroupIn: 278, // [R2] 273.2 pt fits, 281.6 pt wrapped
  gapInGroup: 4.4, // [R1] [R2]
  gapBetween: 10, // [R1]
  gapPerson: 28, // [R1] previous bubble to the next one when a sender name sits between
  nameSize: 11, // [R1]
  nameBaselineAbove: 7.4, // [R1] sender name baseline above the bubble
  nameInset: 14.2, // [R1]
  /** Tail below the bubble's bottom corner. Offsets from that corner. [R1] */
  tail: { arcDeg: 60, tipX: 8.2, tipY: 6.5, joinX: 21.4 },
  photoRadius: 19, // [R4]
  photoMaxW: 262, // estimate, verify
  photoMaxH: 330, // estimate, verify
  photoSquare: 236, // estimate, verify: side of a square photo
  bigEmoji: { 1: 64, 2: 50, 3: 44 } as Record<number, number>, // [R1] three emoji are 45 pt; one and two: estimate, verify
  bigEmojiPitch: 1.17, // [R1] 52.6 pt pitch for 45 pt emoji
  bigEmojiPadY: 14.5, // [R1] emoji to the neighbouring bubble, on top of the gap
  bigEmojiInset: 9, // [R1] from the bubble edge
  dateSize: 11, // estimate, verify
  dateLine: 14, // estimate, verify
  dateGapAbove: 20, // estimate, verify
  dateGapBelow: 10, // estimate, verify
  receiptSize: 11, // [R4] "Delivered" is 52 pt wide
  receiptWeight: 600, // [R4]
  receiptCenter: 13, // [R4] below the bubble's bottom edge
  receiptInset: 20, // [R4] from the bubble's right edge
  receiptHeight: 21, // [R4]
} as const;

export const TYPING_BUBBLE = {
  w: 59, // [R1]
  h: 40, // [R1]
  offsetX: 10, // [R1] from the received bubble edge
  dotR: 4.5, // [R1]
  dotX: [16.4, 29.6, 42.8] as const, // [R1]
  puff1: { x: 5.8, y: -1.7, r: 5.1 }, // [R1] from the bubble's bottom-left
  puff2: { x: -3.4, y: 5.1, r: 2.7 }, // [R1]
} as const;

export const TAPBACK = {
  size: 34, // [R2]
  dx: -2.8, // [R2] circle centre from the bubble's right edge
  dy: -10.4, // [R2] circle centre from the bubble's top edge
  puff1: { x: 11.3, y: 15.9, r: 4.4 }, // [R2] from the circle centre
  puff2: { x: 17.5, y: 23.3, r: 2.4 }, // [R2]
  ring: 1.6, // [R2] gap cut into the bubble around the tapback
  emojiSize: 17, // [R2]
  extraGap: 20, // estimate, verify: room above a bubble with a tapback
  extraGapNamed: 9.5, // [R2] same, when a sender name sits above
} as const;

/* ------------------------------------------------------------- input bar */

export const INPUT = {
  h: 40, // [R1] [R2] [R3]
  plusSize: 40, // [R2] [R3]
  gap: 12, // [R2] [R3]
  marginHidden: 28, // [R2] sides, keyboard hidden
  bottomHidden: 28, // [R2] [R4]
  marginShown: 16, // [R3] sides, keyboard open
  bottomShown: 16.5, // [R3] above the keyboard
  textInset: 16, // [R3]
  textSize: 17, // [R3]
  micFromRight: 22.5, // [R2] mic centre from the field's right edge
  sendW: 38, // [R3]
  sendH: 28, // [R3]
  sendInset: 6, // [R3]
  maxLines: 5, // estimate, verify
  radius: 20, // [R3]
  cursorW: 2, // [R3]
} as const;

/* -------------------------------------------------------------- keyboard */

export const KEYBOARD = {
  h: 337, // [R3]
  radius: 27, // [R3] top corners
  suggestionsCenterY: 28.7, // [R3]
  suggestionsSize: 17, // [R3]
  separatorH: 23, // [R3]
  firstRowY: 56.5, // [R3]
  keyH: 42, // [R3]
  rowPitch: 55, // [R3]
  margin: 7, // [R3]
  keyW: 33.4, // [R3]
  keyGap: 6, // [R3]
  keyRadius: 8.5, // [R3]
  shiftW: 44.8, // [R3]
  bottomSideW: 92.6, // [R3] "123" and return
  letterSize: 25, // [R3]
  labelSize: 17, // [R3] "123"
  iconRowY: 295.6, // [R3] emoji and mic centre from the keyboard top
  emojiX: 49.2, // [R3]
  micX: 351, // [R3]
  popup: { w: 56, h: 58, lift: 7, radius: 14, size: 36 }, // estimate, verify
  emojiSize: 33, // estimate, verify
  emojiCols: 8, // estimate, verify
  emojiRows: 5, // estimate, verify
  emojiTop: 62, // estimate, verify
  emojiPitchY: 43, // estimate, verify
} as const;

/* ---------------------------------------------------------- photo viewer */

export const VIEWER = {
  buttonSize: 44, // [R1] same glass button as the header; placement: estimate, verify
  margin: 16, // estimate, verify
  topCenterY: 84, // estimate, verify
  titleSize: 15, // estimate, verify
  subtitleSize: 12, // estimate, verify
  bottomCenterY: 818, // estimate, verify
  liveTextSize: 38, // [R5]
  dim: 0.45, // [R5] photo dims while an item is selected
  highlightPad: 6, // estimate, verify
  highlightRadius: 8, // estimate, verify
} as const;

export const MENU = {
  w: 250, // [R5] 252.6 pt measured
  radius: 33, // [R5]
  titleH: 72.7, // [R5]
  titleSize: 17, // [R5]
  titleWeight: 600, // [R5]
  inset: 24, // [R5]
  iconX: 36, // [R5] icon centre
  textX: 61, // [R5]
  rowH: 42, // [R5]
  rowsTop: 11.5, // [R5] separator to the first row's top edge
  rowsBottom: 10, // [R5]
  textSize: 17, // [R5]
  gap: 10, // estimate, verify: QR code to menu
} as const;

/* ---------------------------------------------------------------- Safari */

export const SAFARI = {
  margin: 31.5, // [R6]
  bottom: 32, // [R6]
  h: 44, // [R6]
  gap: 8, // [R6]
  textSize: 17, // [R6]
  textWeight: 500, // [R6]
  menuIconX: 21.5, // [R6] page menu icon centre inside the address bar
  stopIconX: 20.5, // [R6] from the address bar's right edge
  textLeft: 35, // estimate, verify: closest a long address comes to the icons
  textRight: 32, // estimate, verify
  textMinScale: 0.88, // estimate, verify: smallest size of a long address
  progressH: 2.4, // estimate, verify
} as const;

/* ------------------------------------------------- body frame and touches */

export const BODY = {
  screenRadius: 62, // estimate, verify: display corner radius
  bezel: 8.6, // from Apple's published body and display widths: 71.9 mm and 66.6 mm
  rim: 7.2, // same
} as const;

export const TOUCH = {
  r: 21, // our own indicator, not an iOS element
  light: 'rgba(90,90,95,0.34)',
  dark: 'rgba(235,235,240,0.36)',
} as const;
