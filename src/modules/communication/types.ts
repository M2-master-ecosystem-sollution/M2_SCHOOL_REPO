/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * WhatsApp-Style Communication Types
 * Theme: M2 Glassy Black & Blue
 */

export type MessageContentType = 'text' | 'image' | 'voice' | 'video' | 'document';

export interface WhatsAppMessage {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderAvatar?: string;
  isOutgoing: boolean;
  type: MessageContentType;
  text?: string;
  caption?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: string;
  duration?: string; // For voice and video: e.g. "0:24", "1:15"
  waveform?: number[]; // Audio waveform bars (0 to 100)
  timestamp: string;
  status: 'sent' | 'delivered' | 'read';
  reactions?: { emoji: string; count: number; byMe?: boolean }[];
  isOfficialBroadcast?: boolean;
}

export type ChannelCategory = 'all' | 'groups' | 'teachers' | 'parents' | 'direct';

export interface WhatsAppChannel {
  id: string;
  name: string;
  type: 'group' | 'direct' | 'broadcast';
  avatar: string;
  description: string;
  participantsCount?: number;
  unreadCount: number;
  isOnline?: boolean;
  isTyping?: boolean;
  category: 'groups' | 'teachers' | 'parents' | 'direct';
  lastMessage?: {
    text: string;
    time: string;
    type: MessageContentType;
    isRead: boolean;
    senderName?: string;
  };
}
