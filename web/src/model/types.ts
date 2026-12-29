import type { DynamicTypeSize } from '../engine/ios-metrics';
import type { FrameRate } from '../engine/timing';

export type Appearance = 'light' | 'dark';
export type Service = 'imessage' | 'sms';
export type PlaybackMode = 'type' | 'scroll';
export type MessageKind = 'text' | 'photo' | 'qr';
export type ReactionKind = 'heart' | 'thumbsUp' | 'thumbsDown' | 'haha' | 'exclaim' | 'question' | 'emoji';

export interface Reaction { kind: ReactionKind; emoji?: string }

export interface Message {
  id: string;
  /** 'me', or the id of a participant. */
  from: string;
  kind: MessageKind;
  text: string;
  /** Photo for 'photo' messages, or the uploaded QR image when qrSource is 'upload'. */
  photo: string | null;
  qrLink: string;
  qrSource: 'generated' | 'upload';
  /** Clock time shown in the status bar from this message on, such as "9:42". Empty keeps the clock. */
  time: string;
  dateLine: { on: boolean; text: string };
  /** Seconds. */
  pauseAfter: number;
  typing: { mode: 'auto' | 'fixed' | 'off'; seconds: number };
  reaction: Reaction | null;
}

export interface Participant { id: string; name: string; avatar: string | null }

/** A part of a picture, as fractions of its width and height. */
export interface Box { x: number; y: number; w: number; h: number }

export interface Asset {
  id: string; name: string; mime: string; dataUrl: string; w: number; h: number;
  /** Where the QR code in the picture is. Null when it has none; missing in projects from before this was looked up. */
  code?: Box | null;
}

export interface PhoneSettings {
  unread: number;
  textSize: DynamicTypeSize;
  bold: boolean;
  background: string | null;
  frame: 'none' | 'body';
  receipt: 'none' | 'delivered' | 'read';
  showTaps: boolean;
  status: { time: string; wifi: boolean; charging: boolean; battery: number; showPercent: boolean; signal: number };
}

export interface ExportSettings {
  size: '9:16' | 'original';
  fps: FrameRate;
  title: string;
  fill: { kind: 'color' | 'blur'; color: string };
  endScreen: 'safari' | 'black';
  endHold: number;
}

export interface Project {
  app: 'imessageinator';
  version: 1;
  seed: number;
  appearance: Appearance;
  service: Service;
  group: { on: boolean; name: string; avatar: string | null };
  /** The first participant is the contact in a one-to-one chat. */
  participants: Participant[];
  messages: Message[];
  phone: PhoneSettings;
  playback: { mode: PlaybackMode; speed: number };
  export: ExportSettings;
  assets: Record<string, Asset>;
}
