import type { SlideFontId } from '../fonts.config';
import type { Asset, Project } from '../model/types';

export type SlideSize = '9:16' | '4:5';
export type SlideKind = 'photo' | 'color' | 'chat' | 'gift';

/** Which part of a picture shows. x and y go from -1 (left or top edge) to 1, zoom from 1 (just fills the space). */
export interface View { x: number; y: number; zoom: number }

export interface Slide {
  id: string;
  kind: SlideKind;
  text: string;
  /** This slide shows BirthdayWishBox. */
  app: boolean;
  /** Who made the photo, or where it is from. */
  credit: string;
  /** Asset id: the photo of a 'photo' slide, or the phone screenshot of a 'gift' slide. */
  picture: string | null;
  view: View;
  /** Dark shade behind the text of a photo slide. 'style' follows the preset. */
  scrim: 'style' | 'on' | 'off';
  /** Place in the preset's palette. Null takes the next color in turn. */
  color: number | null;
  /** Copy of a chat from the Chat video tool, with its own pictures. */
  chat: Project | null;
  /** Seconds into the chat. Null shows the whole chat, before any QR code part. */
  moment: number | null;
}

export interface TextStyle {
  font: SlideFontId;
  weight: number;
  color: string;
  caps: boolean;
  align: 'left' | 'center';
  /** Width in hundredths of the text size. 0 draws none. */
  outline: { width: number; color: string };
  /** 0 to 1. */
  shadow: number;
  /** Where the text of a photo slide may go. Shares of the slide's height (top, bottom) and width (side margins). */
  band: { top: number; bottom: number; side: number };
  /** Text sizes in pixels of the finished slide, which is always 1080 wide. */
  maxSize: number;
  minSize: number;
  lineHeight: number;
}

export interface Preset {
  id: string;
  name: string;
  cover: TextStyle;
  body: TextStyle;
  /** Backgrounds of color slides, and of the slides with a phone. */
  palette: string[];
  /** What a new cover is, and what "--- cover" means in a script. */
  coverKind: 'photo' | 'color';
  /** A thin layer of color over photos. */
  tint: { color: string; amount: number };
  scrim: boolean;
}

export interface SlideshowProject {
  app: 'wishbox-slideshow';
  version: 1;
  size: SlideSize;
  presetId: string;
  /** The user's own presets that this slideshow uses or has used, so the file works in another browser. */
  presets: Preset[];
  /** Variants of the first slide. Each one is exported with the same body. */
  covers: Slide[];
  /** The body: every slide after the cover. */
  slides: Slide[];
  caption: string;
  hashtags: string;
  output: { format: 'jpg' | 'png'; quality: number };
  assets: Record<string, Asset>;
}

/** One slide of a slideshow, by place. */
export interface SlideRef { in: 'covers' | 'slides'; at: number }
