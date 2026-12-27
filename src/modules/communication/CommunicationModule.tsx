/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * MOD-06: WhatsApp-Style Role-Based Institutional Communication
 * Target: M2 Schools Application
 *
 * Supports authorized staff/admin roles with strict responsible-specific routing:
 * - Super Admin <-> School Admins
 * - School Admin <-> Super Admin & school staff (same tenant)
 * - Head Teacher <-> School Admin & Teachers (same tenant)
 * - Teacher <-> School Admin & Head Teacher (same tenant)
 * - Bursar <-> School Admin (same tenant)
 * - Registrar <-> School Admin (same tenant)
 * - Clerk <-> School Admin (same tenant)
 * - Student <-> ANY ROLE: STRICTLY BLOCKED
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useM2Core } from '../../hooks/useM2Core';
import { useBackLayer } from '../../hooks/useGlobalBackHandler';
import { WhatsAppAlertsModule } from '../whatsapp-alerts/WhatsAppAlertsModule';
import {
  ChatContact,
  ChatConversation,
  ChatMessage,
  ChatReplyPreview,
  MessageContentType,
} from '../../core/types';
import {
  Search,
  Send,
  Paperclip,
  Smile,
  Mic,
  Image as ImageIcon,
  FileText,
  Video,
  Play,
  Pause,
  Download,
  Phone,
  PhoneOff,
  Video as VideoCallIcon,
  MicOff,
  Volume2,
  Check,
  CheckCheck,
  X,
  ChevronLeft,
  Info,
  Users,
  MessageSquare,
  MessageSquarePlus,
  Building2,
  Reply,
  Forward,
  Star,
  Trash2,
  Edit3,
  Copy,
  Pin,
  VolumeX,
  MoreVertical,
  CornerUpRight,
  Ban,
  AlertCircle,
} from 'lucide-react';

const EMOJI_LIST = [
  '👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '🔥',
  '📚', '🎓', '🏫', '📝', '✅', '💡', '🎉', '😊',
  '🙌', '🔔', '✨', '📄', '💳', '⏰', '📌', '🤝',
];

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'];

function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  return (
    document.cookie
      .split('; ')
      .find((row) => row.startsWith('m2_csrf='))
      ?.split('=')[1] || ''
  );
}

function formatDateSeparator(iso?: string): string {
  if (!iso) return 'Today';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Today';
  const now = new Date();
  const todayStr = now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === todayStr) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export const CommunicationModule: React.FC = () => {
  const { activeTenant, userSession, permissionEngine, modules } = useM2Core();
  const hasChatAccess = permissionEngine.canAccessChatModule(userSession);
  const canViewWhatsApp =
    modules.some((m) => m.id === 'MOD-21' && m.status === 'installed') &&
    permissionEngine.canAccessModule('MOD-21', userSession, activeTenant.id);
  const [channelTab, setChannelTab] = useState<'chat' | 'whatsapp'>(() =>
    !hasChatAccess || userSession?.role === 'student' ? 'whatsapp' : 'chat'
  );

  const effectiveTab =
    channelTab === 'whatsapp' && canViewWhatsApp
      ? 'whatsapp'
      : hasChatAccess && userSession?.role !== 'student'
        ? 'chat'
        : 'whatsapp';

  return (
    <div className="space-y-4">
      {(canViewWhatsApp || hasChatAccess) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-sky-400/20 pb-3">
          {hasChatAccess && userSession?.role !== 'student' && (
            <button
              type="button"
              onClick={() => setChannelTab('chat')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                effectiveTab === 'chat'
                  ? 'bg-sky-700 text-white border-sky-300/60'
                  : 'bg-slate-900/70 text-slate-300 border-sky-500/25 hover:text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Internal Chat</span>
            </button>
          )}
          {canViewWhatsApp && (
            <button
              type="button"
              onClick={() => setChannelTab('whatsapp')}
              data-testid="comm-tab-whatsapp"
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 cursor-pointer transition-colors ${
                effectiveTab === 'whatsapp'
                  ? 'bg-emerald-700 text-white border-emerald-300/60'
                  : 'bg-slate-900/70 text-slate-300 border-emerald-500/25 hover:text-white'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>WhatsApp Alerts</span>
            </button>
          )}
        </div>
      )}

      {effectiveTab === 'whatsapp' && canViewWhatsApp ? (
        <WhatsAppAlertsModule />
      ) : (
        <InternalChatWorkspace />
      )}
    </div>
  );
};

const InternalChatWorkspace: React.FC = () => {
  const { activeTenant, userSession, chatEngine, permissionEngine } = useM2Core();

  const hasChatAccess = permissionEngine.canAccessChatModule(userSession);
  const canSendMessages = permissionEngine.canSendChatMessage(userSession);

  if (!hasChatAccess || !userSession || userSession.role === 'student') {
    const isBlockedStudent = userSession?.role === 'student';
    return (
      <div className="m2-glass-card rounded-2xl p-8 text-center max-w-xl mx-auto my-12 space-y-4">
        <div className="w-14 h-14 rounded-full bg-slate-900 border-2 border-rose-500/40 flex items-center justify-center mx-auto text-rose-400">
          {isBlockedStudent ? <Ban className="w-7 h-7" /> : <AlertCircle className="w-7 h-7" />}
        </div>
        <h3 className="text-lg font-bold text-white">
          {isBlockedStudent ? 'Messaging Unavailable' : 'Sign In Required'}
        </h3>
        <p className="text-xs text-slate-300">
          {isBlockedStudent
            ? 'Messaging is disabled for student accounts.'
            : 'Sign in to access messages.'}
        </p>
      </div>
    );
  }

  // Live synced state
  const [syncTick, setSyncTick] = useState(0);
  const forceSync = useCallback(() => setSyncTick((t) => t + 1), []);

  useEffect(() => {
    const unsub = chatEngine.subscribe(forceSync);
    return () => unsub();
  }, [chatEngine, forceSync]);

  // Eligible contacts strictly filtered by role & tenant
  const eligibleContacts = useMemo(
    () => chatEngine.getEligibleContacts(userSession, activeTenant.id),
    [chatEngine, userSession, activeTenant.id, syncTick]
  );

  // Authorized conversations for current user
  const conversations = useMemo(
    () => chatEngine.getConversationsForUser(userSession, activeTenant.id),
    [chatEngine, userSession, activeTenant.id, syncTick]
  );

  const [activeConversationId, setActiveConversationId] = useState<string>('');

  // Keep active conversation valid on login / role / tenant switch
  useEffect(() => {
    if (conversations.length === 0) {
      setActiveConversationId('');
      return;
    }
    if (!conversations.find((c) => c.id === activeConversationId)) {
      setActiveConversationId(conversations[0].id);
    }
  }, [conversations, activeConversationId]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);
  const otherParticipant = activeConversation?.participants.find((p) => p.id !== userSession.id);
  const otherContactMeta = eligibleContacts.find((c) => c.id === otherParticipant?.id);

  // Mark conversation as read only when unread incoming messages exist
  useEffect(() => {
    if (!activeConversationId || !userSession || !activeConversation) return;
    const hasUnreadCount = (activeConversation.unreadByUser?.[userSession.id] ?? 0) > 0;
    const rawMsgs = (() => {
      try {
        return chatEngine.getMessages(activeConversationId, userSession);
      } catch {
        return [];
      }
    })();
    const hasUnreadIncoming = rawMsgs.some(
      (m) => m.recipientId === userSession.id && m.status !== 'read'
    );
    if (!hasUnreadCount && !hasUnreadIncoming) return;

    chatEngine.markConversationAsRead(activeConversationId, userSession);
    fetch(`/api/chat/conversations/${activeConversationId}/read`, {
      method: 'POST',
      headers: { 'X-CSRF-Token': getCsrfToken() },
    }).catch(() => {});
  }, [activeConversationId, activeConversation, userSession, chatEngine, syncTick]);

  const messages = useMemo(() => {
    if (!activeConversationId) return [];
    try {
      return chatEngine.getMessages(activeConversationId, userSession);
    } catch {
      return [];
    }
  }, [activeConversationId, userSession, chatEngine, syncTick]);

  // Server hydration for conversations & active thread messages
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/chat/conversations?tenantId=${encodeURIComponent(activeTenant.id)}`, {
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.conversations)) {
          chatEngine.upsertServerConversations(data.conversations);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [chatEngine, userSession.id, activeTenant.id]);

  useEffect(() => {
    if (!activeConversationId) return;
    let cancelled = false;
    fetch(
      `/api/chat/conversations/${encodeURIComponent(activeConversationId)}/messages?tenantId=${encodeURIComponent(activeTenant.id)}`,
      { credentials: 'include' }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.messages)) {
          chatEngine.upsertServerMessages(activeConversationId, data.messages);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [chatEngine, activeConversationId, activeTenant.id]);

  // UI & WhatsApp Feature States
  const [searchQuery, setSearchQuery] = useState('');
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'groups' | 'unread' | 'admins' | 'staff' | 'teachers' | 'students'>('all');
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>('list');

  // Composer states
  const [textInput, setTextInput] = useState('');
  const [draftsByConv, setDraftsByConv] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<ChatReplyPreview | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showContactPicker, setShowContactPicker] = useState(false);
  const [contactSearchQuery, setContactSearchQuery] = useState('');

  // WhatsApp Message Action Menus & Modals
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [forwardSourceMsg, setForwardSourceMsg] = useState<ChatMessage | null>(null);
  const [deleteDialogMsg, setDeleteDialogMsg] = useState<ChatMessage | null>(null);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [infoDrawerTab, setInfoDrawerTab] = useState<'overview' | 'media' | 'starred'>('overview');
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption?: string } | null>(null);
  const [toast, setToast] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  // Voice Note Recording & Playback States
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingSecondsRef = useRef(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [audioPlaybackRate, setAudioPlaybackRate] = useState<1 | 1.5 | 2>(1);

  // Simulated WhatsApp Call Overlay
  const [callState, setCallState] = useState<{
    active: boolean;
    mode: 'voice' | 'video';
    contactName: string;
    contactRole: string;
    avatar: string;
    status: 'ringing' | 'connected';
    seconds: number;
    muted: boolean;
  } | null>(null);

  // Pending attachment preview
  const [pendingFile, setPendingFile] = useState<{
    type: 'image' | 'video' | 'document';
    file: File;
    previewUrl: string;
    name: string;
    size: string;
  } | null>(null);

  const imageVideoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3200);
  }, []);

  useBackLayer({
    id: 'mod06-forward-modal',
    priority: 'modal',
    isOpen: Boolean(forwardSourceMsg),
    onClose: () => setForwardSourceMsg(null),
    label: 'Forward Message',
  });

  useBackLayer({
    id: 'mod06-delete-dialog-modal',
    priority: 'modal',
    isOpen: Boolean(deleteDialogMsg),
    onClose: () => setDeleteDialogMsg(null),
    label: 'Delete Message',
  });

  useBackLayer({
    id: 'mod06-pending-attachment-modal',
    priority: 'modal',
    isOpen: Boolean(pendingFile),
    onClose: () => setPendingFile(null),
    label: 'Attachment Preview',
  });

  useBackLayer({
    id: 'mod06-lightbox-fullscreen',
    priority: 'fullscreen',
    isOpen: Boolean(lightboxImage),
    onClose: () => setLightboxImage(null),
    label: 'Media Preview',
  });

  useBackLayer({
    id: 'mod06-call-fullscreen',
    priority: 'fullscreen',
    isOpen: Boolean(callState?.active),
    onClose: () => setCallState(null),
    label: callState?.mode === 'video' ? 'Video Call' : 'Voice Call',
  });

  useBackLayer({
    id: 'mod06-info-drawer',
    priority: 'drawer',
    isOpen: showInfoDrawer,
    onClose: () => setShowInfoDrawer(false),
    label: 'Conversation Info',
  });

  useBackLayer({
    id: 'mod06-contact-picker-drawer',
    priority: 'drawer',
    isOpen: showContactPicker,
    onClose: () => setShowContactPicker(false),
    label: 'New Conversation',
  });

  useBackLayer({
    id: 'mod06-inchat-search-drawer',
    priority: 'drawer',
    isOpen: inChatSearchOpen,
    onClose: () => setInChatSearchOpen(false),
    label: 'Message Search',
  });

  useBackLayer({
    id: 'mod06-attachment-menu-drawer',
    priority: 'drawer',
    isOpen: showAttachmentMenu,
    onClose: () => setShowAttachmentMenu(false),
    label: 'Attachment Menu',
  });

  useBackLayer({
    id: 'mod06-emoji-picker-drawer',
    priority: 'drawer',
    isOpen: showEmojiPicker,
    onClose: () => setShowEmojiPicker(false),
    label: 'Emoji Picker',
  });

  useBackLayer({
    id: 'mod06-message-actions-drawer',
    priority: 'drawer',
    isOpen: Boolean(activeActionMsgId),
    onClose: () => setActiveActionMsgId(null),
    label: 'Message Actions',
  });

  useBackLayer({
    id: 'mod06-mobile-chat-pane',
    priority: 'nested',
    isOpen: mobilePane === 'chat',
    onClose: () => setMobilePane('list'),
    label: 'Conversations List',
  });

  // Auto-scroll to bottom when conversation changes or new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConversationId]);

  // Call timer tick
  useEffect(() => {
    if (!callState?.active) return;
    const connectTimer =
      callState.status === 'ringing'
        ? setTimeout(() => {
            setCallState((prev) => (prev ? { ...prev, status: 'connected' } : null));
          }, 1800)
        : null;
    const tickTimer =
      callState.status === 'connected'
        ? setInterval(() => {
            setCallState((prev) => (prev ? { ...prev, seconds: prev.seconds + 1 } : null));
          }, 1000)
        : null;
    return () => {
      if (connectTimer) clearTimeout(connectTimer);
      if (tickTimer) clearInterval(tickTimer);
    };
  }, [callState?.active, callState?.status]);

  // Clean up audio player on unmount
  useEffect(() => {
    return () => {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, []);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Switch active conversation cleanly (preserving drafts)
  const selectConversation = (convId: string) => {
    if (activeConversationId && activeConversationId !== convId) {
      setDraftsByConv((prev) => ({ ...prev, [activeConversationId]: textInput }));
    }
    setActiveConversationId(convId);
    setTextInput(draftsByConv[convId] || '');
    setReplyingTo(null);
    setEditingMessage(null);
    setActiveActionMsgId(null);
    setMobilePane('chat');
  };

  // Role filter chips tailored to what roles & groups exist for caller
  const hasSchoolGroup = useMemo(
    () =>
      (userSession.role === 'school_admin' || userSession.role === 'teacher') &&
      conversations.some((c) => c.type === 'group'),
    [conversations, userSession.role]
  );

  const availableFilterTabs = useMemo(() => {
    const tabs: Array<{ id: typeof roleFilter; label: string }> = [
      { id: 'all', label: 'All' },
      ...(hasSchoolGroup ? [{ id: 'groups' as const, label: 'School Group' }] : []),
      { id: 'unread', label: 'Unread' },
    ];
    const roles = new Set(eligibleContacts.map((c) => c.role));
    if (roles.has('super_admin') || roles.has('school_admin')) {
      tabs.push({ id: 'admins', label: 'Admins' });
    }
    if (roles.has('teacher') || roles.has('head_teacher')) {
      tabs.push({ id: 'teachers', label: 'Teachers' });
    }
    if (roles.has('bursar') || roles.has('registrar') || roles.has('clerk')) {
      tabs.push({ id: 'staff', label: 'Staff' });
    }
    if (roles.has('student')) {
      tabs.push({ id: 'students', label: 'Students' });
    }
    return tabs;
  }, [eligibleContacts, hasSchoolGroup]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      const q = searchQuery.trim().toLowerCase();
      if (conv.type === 'group') {
        const groupTitle = (conv.groupName || 'School Chat Group').toLowerCase();
        const matchesGroupSearch =
          !q ||
          groupTitle.includes(q) ||
          'school chat group'.includes(q) ||
          (conv.lastMessage?.text && conv.lastMessage.text.toLowerCase().includes(q));
        if (!matchesGroupSearch) return false;
        if (roleFilter === 'unread') return (conv.unreadByUser?.[userSession.id] ?? 0) > 0;
        if (roleFilter === 'groups' || roleFilter === 'all') return true;
        return false;
      }

      const other = conv.participants.find((p) => p.id !== userSession.id);
      if (!other) return false;

      const matchesSearch =
        !q ||
        other.fullName.toLowerCase().includes(q) ||
        other.role.toLowerCase().includes(q) ||
        (conv.lastMessage?.text && conv.lastMessage.text.toLowerCase().includes(q));
      if (!matchesSearch) return false;

      if (roleFilter === 'groups') return false;
      if (roleFilter === 'unread') return (conv.unreadByUser?.[userSession.id] ?? 0) > 0;
      if (roleFilter === 'admins') return other.role === 'super_admin' || other.role === 'school_admin';
      if (roleFilter === 'teachers') return other.role === 'teacher' || other.role === 'head_teacher';
      if (roleFilter === 'staff') return other.role === 'bursar' || other.role === 'registrar' || other.role === 'clerk';
      if (roleFilter === 'students') return other.role === 'student';
      return true;
    });
  }, [conversations, userSession.id, searchQuery, roleFilter]);

  const filteredEligibleContacts = useMemo(() => {
    const q = contactSearchQuery.trim().toLowerCase();
    if (!q) return eligibleContacts;
    return eligibleContacts.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        (c.responsibilityLabel && c.responsibilityLabel.toLowerCase().includes(q)) ||
        c.tenantName.toLowerCase().includes(q)
    );
  }, [eligibleContacts, contactSearchQuery]);

  const handleSelectContact = (contact: ChatContact) => {
    try {
      const conv = chatEngine.createOrGetConversation(userSession, contact, activeTenant.id);
      selectConversation(conv.id);
      setShowContactPicker(false);
      setContactSearchQuery('');
      fetch('/api/chat/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ recipientId: contact.id, tenantId: activeTenant.id }),
      }).catch(() => {});
    } catch (err: any) {
      showToast(err.message || 'Unable to initiate conversation.', 'error');
    }
  };

  // Typing indicator trigger
  const handleInputChange = (val: string) => {
    setTextInput(val);
    if (!activeConversationId) return;
    chatEngine.setTypingStatus(activeConversationId, userSession, Boolean(val.trim()));
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      chatEngine.setTypingStatus(activeConversationId, userSession, false);
    }, 2200);
  };

  // Send or Edit Message
  const handleSendMessage = async (customPayload?: Partial<ChatMessage>) => {
    if (!canSendMessages || !activeConversationId) return;

    // Handle Edit mode
    if (editingMessage && !pendingFile && !customPayload) {
      const trimmed = textInput.trim();
      if (!trimmed) return;
      try {
        await chatEngine.editMessage(activeConversationId, editingMessage.id, trimmed, userSession);
        fetch(`/api/chat/conversations/${activeConversationId}/messages/${editingMessage.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': getCsrfToken(),
          },
          body: JSON.stringify({ action: 'edit', text: trimmed }),
        }).catch(() => {});
        setEditingMessage(null);
        setTextInput('');
        showToast('Message updated');
      } catch (err: any) {
        showToast(err.message || 'Unable to edit message', 'error');
      }
      return;
    }

    if (!textInput.trim() && !pendingFile && !customPayload) return;

    let messageType: MessageContentType = (customPayload?.type as MessageContentType) || 'text';
    let mediaUrl = customPayload?.mediaUrl;
    let mediaName = customPayload?.mediaName;
    let mediaSize = customPayload?.mediaSize;
    let caption = customPayload?.caption;

    if (pendingFile) {
      messageType = pendingFile.type;
      mediaUrl = pendingFile.previewUrl;
      mediaName = pendingFile.name;
      mediaSize = pendingFile.size;
      caption = textInput.trim() || undefined;
    }

    const payload = {
      text: pendingFile ? undefined : customPayload?.text ?? textInput.trim(),
      type: messageType,
      caption,
      mediaUrl,
      mediaName,
      mediaSize,
      duration: customPayload?.duration,
      waveform: customPayload?.waveform,
      replyTo: replyingTo || undefined,
      isForwarded: customPayload?.isForwarded,
    };

    try {
      const sent = await chatEngine.sendMessage(activeConversationId, userSession, payload, activeTenant.id);
      setTextInput('');
      setDraftsByConv((prev) => ({ ...prev, [activeConversationId]: '' }));
      setReplyingTo(null);
      setPendingFile(null);
      setShowAttachmentMenu(false);
      setShowEmojiPicker(false);

      fetch(`/api/chat/conversations/${activeConversationId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({
          ...payload,
          id: sent.id,
          tenantId: activeTenant.id,
        }),
      }).catch(() => {});
    } catch (err: any) {
      showToast(`Message blocked by policy: ${err.message}`, 'error');
    }
  };

  // Real Voice Recording via MediaRecorder with graceful fallback
  const startRecording = async () => {
    setIsRecording(true);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
    audioChunksRef.current = [];

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.start();
      } catch {
        mediaRecorderRef.current = null;
      }
    }

    recordingTimerRef.current = setInterval(() => {
      recordingSecondsRef.current += 1;
      setRecordingSeconds(recordingSecondsRef.current);
    }, 1000);
  };

  const stopRecordingAndSend = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    const recordedDuration = formatTimer(Math.max(1, recordingSecondsRef.current));
    setIsRecording(false);
    setRecordingSeconds(0);

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = blob.size > 0 ? URL.createObjectURL(blob) : undefined;
        recorder.stream.getTracks().forEach((t) => t.stop());
        handleSendMessage({
          type: 'voice',
          duration: recordedDuration,
          mediaUrl: url,
          waveform: [35, 65, 90, 45, 95, 70, 50, 85, 40, 75, 88, 55, 68, 42],
        });
      };
      recorder.stop();
    } else {
      handleSendMessage({
        type: 'voice',
        duration: recordedDuration,
        waveform: [35, 65, 90, 45, 95, 70, 50, 85, 40, 75, 88, 55, 68, 42],
      });
    }
    mediaRecorderRef.current = null;
  };

  const cancelRecording = () => {
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSeconds(0);
  };

  const toggleVoicePlayback = (msg: ChatMessage) => {
    if (playingAudioId === msg.id) {
      audioPlayerRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }

    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
    }

    if (msg.mediaUrl) {
      const audio = new Audio(msg.mediaUrl);
      audio.playbackRate = audioPlaybackRate;
      audio.onended = () => setPlayingAudioId(null);
      audioPlayerRef.current = audio;
      audio.play().catch(() => {});
    } else {
      // Visual fallback playback timer if synthetic voice note
      setTimeout(() => {
        setPlayingAudioId((curr) => (curr === msg.id ? null : curr));
      }, 3500);
    }
    setPlayingAudioId(msg.id);
  };

  const cyclePlaybackRate = () => {
    const nextRate: 1 | 1.5 | 2 = audioPlaybackRate === 1 ? 1.5 : audioPlaybackRate === 1.5 ? 2 : 1;
    setAudioPlaybackRate(nextRate);
    if (audioPlayerRef.current) {
      audioPlayerRef.current.playbackRate = nextRate;
    }
  };

  const handleToggleReaction = (msg: ChatMessage, emoji: string) => {
    chatEngine.toggleReaction(activeConversationId, msg.id, emoji, userSession);
    fetch(`/api/chat/conversations/${activeConversationId}/messages/${msg.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({ action: 'react', emoji }),
    }).catch(() => {});
    setActiveActionMsgId(null);
  };

  const handleToggleStar = (msg: ChatMessage) => {
    const starred = chatEngine.toggleStarMessage(activeConversationId, msg.id, userSession);
    fetch(`/api/chat/conversations/${activeConversationId}/messages/${msg.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': getCsrfToken(),
      },
      body: JSON.stringify({ action: 'star' }),
    }).catch(() => {});
    showToast(starred ? 'Message starred' : 'Removed from starred messages');
    setActiveActionMsgId(null);
  };

  const handleCopyMessage = (msg: ChatMessage) => {
    const content = msg.text || msg.caption || msg.mediaName || '';
    if (content && navigator.clipboard) {
      navigator.clipboard.writeText(content).catch(() => {});
      showToast('Copied to clipboard');
    }
    setActiveActionMsgId(null);
  };

  const handleDeleteMessage = async (mode: 'for_me' | 'for_everyone') => {
    if (!deleteDialogMsg || !activeConversationId) return;
    try {
      await chatEngine.deleteMessage(activeConversationId, deleteDialogMsg.id, userSession, mode);
      fetch(`/api/chat/conversations/${activeConversationId}/messages/${deleteDialogMsg.id}?mode=${mode}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': getCsrfToken() },
      }).catch(() => {});
      showToast(mode === 'for_everyone' ? 'Message deleted for everyone' : 'Message deleted for you');
    } catch (err: any) {
      showToast(err.message || 'Unable to delete message', 'error');
    }
    setDeleteDialogMsg(null);
  };

  const handleForwardToContact = async (targetContact: ChatContact) => {
    if (!forwardSourceMsg || !activeConversationId) return;
    try {
      const sent = await chatEngine.forwardMessage(
        activeConversationId,
        forwardSourceMsg.id,
        targetContact,
        userSession,
        activeTenant.id
      );
      showToast(`Forwarded to ${targetContact.fullName}`);
      setForwardSourceMsg(null);
      fetch('/api/chat/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': getCsrfToken(),
        },
        body: JSON.stringify({ recipientId: targetContact.id, tenantId: activeTenant.id }),
      })
        .then(() =>
          fetch(`/api/chat/conversations/${sent.conversationId}/messages`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-CSRF-Token': getCsrfToken(),
            },
            body: JSON.stringify({
              id: sent.id,
              recipientId: targetContact.id,
              text: sent.text,
              type: sent.type,
              caption: sent.caption,
              mediaName: sent.mediaName,
              mediaSize: sent.mediaSize,
              duration: sent.duration,
              isForwarded: true,
              tenantId: activeTenant.id,
            }),
          })
        )
        .catch(() => {});
    } catch (err: any) {
      showToast(err.message || 'Unable to forward message', 'error');
    }
  };

  const scrollToMessage = (messageId: string) => {
    const el = messageRefs.current[messageId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-sky-400', 'rounded-2xl');
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-sky-400', 'rounded-2xl');
      }, 1400);
    }
  };

  // Filtered messages if in-chat search is active
  const visibleMessages = useMemo(() => {
    if (!inChatSearchOpen || !inChatSearchQuery.trim()) return messages;
    const q = inChatSearchQuery.toLowerCase();
    return messages.filter(
      (m) =>
        (m.text && m.text.toLowerCase().includes(q)) ||
        (m.caption && m.caption.toLowerCase().includes(q)) ||
        (m.mediaName && m.mediaName.toLowerCase().includes(q))
    );
  }, [messages, inChatSearchOpen, inChatSearchQuery]);

  const sharedMediaMessages = useMemo(
    () => messages.filter((m) => !m.isDeletedForEveryone && (m.type === 'image' || m.type === 'video' || m.type === 'document')),
    [messages]
  );

  const starredMessages = useMemo(
    () => messages.filter((m) => !m.isDeletedForEveryone && m.starredByUserIds?.includes(userSession.id)),
    [messages, userSession.id]
  );

  const isOtherTyping = Boolean(
    otherParticipant &&
      activeConversation?.typingByUser?.[otherParticipant.id] &&
      Date.now() - activeConversation.typingByUser[otherParticipant.id] < 3500
  );

  const isPinned = Boolean(activeConversation?.pinnedByUser?.[userSession.id]);
  const isMuted = Boolean(activeConversation?.mutedByUser?.[userSession.id]);

  return (
    <div className="space-y-4 relative">
      {/* Inline Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border-2 text-xs font-medium shadow-[0_12px_32px_rgba(0,0,0,0.85)] backdrop-blur-xl flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-400/70 text-rose-100'
              : 'bg-slate-900/95 border-emerald-400/70 text-emerald-100'
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}

      {/* Channel Toolbar */}
      <div className="m2-glass-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <span className="font-semibold text-white truncate">{activeTenant.name}</span>
          <span className="text-[11px] font-mono text-sky-300">{activeTenant.code}</span>
        </div>
        <button
          type="button"
          onClick={() => setShowContactPicker(!showContactPicker)}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-300/40 shadow-[0_6px_16px_rgba(16,185,129,0.3)] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Users className="w-3.5 h-3.5" />
          <span>Contacts ({eligibleContacts.length})</span>
        </button>
      </div>

      {/* Main WhatsApp-Style Glass Workspace */}
      <div className="m2-glass-card rounded-2xl overflow-hidden h-[calc(100dvh-14rem)] min-h-[440px] max-h-[820px] flex flex-col md:flex-row relative">
        {/* LEFT PANE: Chats List */}
        <aside
          className={`w-full md:w-80 lg:w-96 flex flex-col border-r-2 border-sky-400/30 bg-[#030712]/90 backdrop-blur-xl shrink-0 ${
            mobilePane === 'chat' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* WhatsApp-Style Profile & Actions Header */}
          <div className="p-3.5 border-b-2 border-sky-400/20 flex items-center justify-between bg-slate-950/70 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-emerald-600 to-sky-500 border-2 border-white/25 flex items-center justify-center text-white font-bold text-xs shadow-md shrink-0">
                {userSession.fullName
                  .split(' ')
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-white truncate">Chats · {userSession.fullName}</h3>
                <span className="text-[10px] text-emerald-400 font-mono uppercase">
                  {userSession.role.replace('_', ' ')}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowContactPicker(!showContactPicker);
                  setContactSearchQuery('');
                }}
                title="New chat with responsible contact"
                className="p-2 hover:bg-slate-800 rounded-xl text-emerald-400 hover:text-white transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Input */}
          <div className="p-2.5 border-b border-sky-400/15 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search or start new chat..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs pl-9 pr-8 py-2 rounded-xl m2-glass-input placeholder:text-slate-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* WhatsApp Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 border-b border-sky-400/15 text-[11px] shrink-0">
            {availableFilterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3 py-1 rounded-full font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  roleFilter === tab.id
                    ? 'bg-emerald-600 border-emerald-400/60 text-white shadow-sm'
                    : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Eligible Contacts Directory Drawer */}
          {showContactPicker && (
            <div className="p-3 bg-slate-950/95 border-b-2 border-emerald-400/40 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span className="flex items-center gap-1.5 text-emerald-300">
                  <Users className="w-3.5 h-3.5" /> Start New Chat
                </span>
                <button
                  type="button"
                  onClick={() => setShowContactPicker(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                value={contactSearchQuery}
                onChange={(e) => setContactSearchQuery(e.target.value)}
                placeholder="Filter by name or role..."
                className="w-full text-xs px-3 py-1.5 rounded-lg m2-glass-input focus:outline-none"
              />
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {filteredEligibleContacts.length === 0 ? (
                  <div className="text-[11px] text-slate-500 text-center py-3">
                    No matching responsible contacts found.
                  </div>
                ) : (
                  filteredEligibleContacts.map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => handleSelectContact(contact)}
                      className="w-full text-left p-2 rounded-xl bg-slate-900/75 hover:bg-emerald-950/50 border-2 border-slate-800 hover:border-emerald-400/50 flex items-center justify-between gap-2 transition-colors group cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <span className="w-8 h-8 rounded-full bg-slate-800 border border-sky-400/30 flex items-center justify-center text-sm">
                            {contact.avatar}
                          </span>
                          {contact.isOnline && (
                            <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-400 border border-slate-950" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white group-hover:text-emerald-300 truncate">
                            {contact.fullName}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {contact.role.replace('_', ' ')} · {contact.responsibilityLabel || contact.tenantName}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] text-emerald-400 font-mono shrink-0">Message →</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Conversations List */}
          <div className="flex-1 overflow-y-auto divide-y divide-sky-400/10">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 space-y-2.5">
                <MessageSquare className="w-7 h-7 text-slate-600 mx-auto" />
                <p>No conversations match your filter.</p>
                <button
                  type="button"
                  onClick={() => setShowContactPicker(true)}
                  className="text-emerald-400 hover:text-emerald-300 font-medium underline text-xs cursor-pointer"
                >
                  Start a WhatsApp chat with a responsible contact
                </button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isGroup = conv.type === 'group';
                const other = !isGroup ? conv.participants.find((p) => p.id !== userSession.id) : undefined;
                const isActive = conv.id === activeConversationId;
                if (!isGroup && !other) return null;

                const unread = conv.unreadByUser?.[userSession.id] ?? 0;
                const convPinned = Boolean(conv.pinnedByUser?.[userSession.id]);
                const convMuted = Boolean(conv.mutedByUser?.[userSession.id]);
                const convTyping = Boolean(
                  !isGroup &&
                    other &&
                    conv.typingByUser?.[other.id] &&
                    Date.now() - conv.typingByUser[other.id] < 3500
                );
                const draft = draftsByConv[conv.id];
                const lastSentByMe = conv.lastMessage?.senderId === userSession.id;
                const displayTitle = isGroup
                  ? conv.groupName || `${activeTenant.name} · School Chat Group`
                  : other!.fullName;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectConversation(conv.id)}
                    className={`w-full text-left p-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      isActive ? 'bg-sky-950/65 border-l-4 border-l-emerald-400' : 'hover:bg-slate-900/60'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center text-lg shadow-inner border-2 ${
                          isGroup
                            ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300'
                            : 'bg-slate-900 border-sky-400/35'
                        }`}
                      >
                        {isGroup ? <Users className="w-5 h-5" /> : other?.avatar || '👤'}
                      </div>
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#030712]" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-white truncate">{displayTitle}</span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            unread > 0 ? 'text-emerald-400 font-bold' : 'text-slate-400'
                          }`}
                        >
                          {conv.lastMessage?.timestamp || 'New'}
                        </span>
                      </div>

                      {isGroup && (
                        <div className="text-[10px] text-emerald-300 mt-0.5">
                          {conv.participants.length} members
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <div className="flex items-center gap-1 min-w-0">
                          {convTyping ? (
                            <span className="text-[11px] text-emerald-400 font-medium italic">typing...</span>
                          ) : draft ? (
                            <span className="text-[11px] text-rose-400 truncate">
                              <span className="font-semibold">Draft:</span> {draft}
                            </span>
                          ) : (
                            <>
                              {lastSentByMe && conv.lastMessage && (
                                <span className="shrink-0">
                                  {conv.lastMessage.status === 'read' ? (
                                    <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                                  ) : conv.lastMessage.status === 'delivered' ? (
                                    <CheckCheck className="w-3.5 h-3.5 text-slate-400" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5 text-slate-400" />
                                  )}
                                </span>
                              )}
                              <p className="text-[11px] text-slate-400 truncate">
                                {conv.lastMessage
                                  ? isGroup
                                    ? `${conv.lastMessage.senderId === userSession.id ? 'You' : conv.lastMessage.senderName}: ${conv.lastMessage.text}`
                                    : conv.lastMessage.text
                                  : isGroup
                                  ? 'School Admin & Teachers group discussion'
                                  : `Direct channel (${other?.role.replace('_', ' ')})`}
                              </p>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {convPinned && <Pin className="w-3 h-3 text-slate-400" />}
                          {convMuted && <VolumeX className="w-3 h-3 text-slate-500" />}
                          {unread > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-slate-950 font-bold text-[10px] flex items-center justify-center">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANE: WhatsApp Conversation Thread */}
        <section
          className={`flex-1 flex flex-col bg-[#040a16]/85 backdrop-blur-md relative h-full min-w-0 ${
            mobilePane === 'list' ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Active Chat Header */}
          {activeConversation && (activeConversation.type === 'group' || otherParticipant) ? (
            <div className="h-16 px-3 sm:px-4 border-b-2 border-sky-400/25 flex items-center justify-between bg-slate-950/80 backdrop-blur-md shrink-0 z-10 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobilePane('list')}
                  className="md:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Back to chats"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInfoDrawer(!showInfoDrawer)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
                >
                  <div className="relative shrink-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-lg shadow-md border-2 ${
                        activeConversation.type === 'group'
                          ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300'
                          : 'bg-slate-900 border-sky-400/40'
                      }`}
                    >
                      {activeConversation.type === 'group' ? <Users className="w-5 h-5" /> : otherParticipant?.avatar || '👤'}
                    </div>
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-slate-950" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate group-hover:text-emerald-300 transition-colors">
                      {activeConversation.type === 'group'
                        ? activeConversation.groupName || `${activeTenant.name} · School Chat Group`
                        : otherParticipant?.fullName}
                    </h4>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-400 truncate">
                      {activeConversation.type === 'group' ? (
                        <span className="text-sky-300">
                          {activeConversation.participants.length} members
                        </span>
                      ) : (
                        <>
                          {isOtherTyping ? (
                            <span className="text-emerald-400 font-semibold">typing...</span>
                          ) : (
                            <span className="text-emerald-400 font-medium">
                              {otherContactMeta?.isOnline === false ? otherContactMeta.lastSeen || 'offline' : 'online'}
                            </span>
                          )}
                          <span>·</span>
                          <span className="text-sky-300 capitalize truncate">
                            {otherParticipant?.role.replace('_', ' ')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              </div>

              {/* WhatsApp Header Controls: Video, Voice, Search, Info */}
              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {activeConversation.type !== 'group' && otherParticipant && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setCallState({
                          active: true,
                          mode: 'video',
                          contactName: otherParticipant.fullName,
                          contactRole: otherParticipant.role.replace('_', ' '),
                          avatar: otherParticipant.avatar || '👤',
                          status: 'ringing',
                          seconds: 0,
                          muted: false,
                        })
                      }
                      title="Video call"
                      className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <VideoCallIcon className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCallState({
                          active: true,
                          mode: 'voice',
                          contactName: otherParticipant.fullName,
                          contactRole: otherParticipant.role.replace('_', ' '),
                          avatar: otherParticipant.avatar || '👤',
                          status: 'ringing',
                          seconds: 0,
                          muted: false,
                        })
                      }
                      title="Voice call"
                      className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setInChatSearchOpen(!inChatSearchOpen);
                    setInChatSearchQuery('');
                  }}
                  title="Search messages in chat"
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${
                    inChatSearchOpen ? 'bg-sky-600/30 text-sky-300' : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInfoDrawer(!showInfoDrawer)}
                  title={activeConversation.type === 'group' ? 'Group info & members' : 'Contact info & chat options'}
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${
                    showInfoDrawer ? 'bg-sky-600/30 text-sky-300' : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="h-16 px-4 border-b-2 border-sky-400/20 flex items-center justify-between bg-slate-950/75">
              <span className="text-xs text-slate-400">Select a conversation or start a new chat</span>
            </div>
          )}

          {/* In-Chat Search Bar */}
          {inChatSearchOpen && activeConversation && (
            <div className="px-4 py-2 bg-slate-950/90 border-b-2 border-sky-400/25 flex items-center gap-2 shrink-0">
              <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={inChatSearchQuery}
                onChange={(e) => setInChatSearchQuery(e.target.value)}
                placeholder="Search messages in this chat..."
                className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
              {inChatSearchQuery && (
                <span className="text-[10px] font-mono text-slate-400">
                  {visibleMessages.length} found
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setInChatSearchOpen(false);
                  setInChatSearchQuery('');
                }}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Messages Stream with WhatsApp-Style Pattern Backdrop */}
          <div
            className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3 relative"
            style={{
              backgroundImage:
                'radial-gradient(rgba(56, 189, 248, 0.06) 1px, transparent 1px), radial-gradient(rgba(16, 185, 129, 0.05) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
              backgroundPosition: '0 0, 14px 14px',
            }}
          >
            {!activeConversation ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2.5">
                <div className="w-14 h-14 rounded-full bg-emerald-950/50 border-2 border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <MessageSquare className="w-7 h-7" />
                </div>
                <h4 className="text-sm font-bold text-white">Messages</h4>
                <p className="text-xs text-slate-400 max-w-sm">
                  Select a chat or open Contacts to start a conversation.
                </p>
              </div>
            ) : visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <p className="text-xs text-slate-400">
                  {inChatSearchQuery ? 'No messages matched your search.' : 'No messages yet.'}
                </p>
              </div>
            ) : (
              visibleMessages.map((msg, idx) => {
                const isMe = msg.senderId === userSession.id;
                const isStarred = Boolean(msg.starredByUserIds?.includes(userSession.id));
                const currentDateLabel = formatDateSeparator(msg.createdAt);
                const prevDateLabel = idx > 0 ? formatDateSeparator(visibleMessages[idx - 1].createdAt) : '';
                const showDateHeader = idx === 0 || currentDateLabel !== prevDateLabel;

                return (
                  <React.Fragment key={msg.id}>
                    {showDateHeader && (
                      <div className="flex justify-center my-2">
                        <span className="px-3 py-1 rounded-xl bg-slate-900/90 border-2 border-slate-700/70 text-[10px] font-semibold text-slate-300 shadow-md">
                          {currentDateLabel}
                        </span>
                      </div>
                    )}

                    <div
                      ref={(el) => {
                        messageRefs.current[msg.id] = el;
                      }}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} max-w-[88%] sm:max-w-[74%] ${
                        isMe ? 'ml-auto' : 'mr-auto'
                      } transition-all`}
                    >
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl text-xs relative group ${
                          isMe ? 'm2-whatsapp-sent text-white rounded-tr-none' : 'm2-whatsapp-received text-slate-100 rounded-tl-none'
                        }`}
                      >
                        {/* Sender Name for incoming messages */}
                        {!isMe && (
                          <div className="text-[10px] font-bold text-sky-300 mb-1">
                            {msg.senderName} · <span className="capitalize font-normal text-slate-400">{msg.senderRole.replace('_', ' ')}</span>
                          </div>
                        )}

                        {/* Forwarded Label */}
                        {msg.isForwarded && !msg.isDeletedForEveryone && (
                          <div className="flex items-center gap-1 text-[10px] italic text-slate-300/80 mb-1">
                            <CornerUpRight className="w-3 h-3" />
                            <span>Forwarded</span>
                          </div>
                        )}

                        {/* Quoted Reply Block */}
                        {msg.replyTo && !msg.isDeletedForEveryone && (
                          <button
                            type="button"
                            onClick={() => scrollToMessage(msg.replyTo!.id)}
                            className="w-full text-left mb-2 p-2 rounded-xl bg-black/30 border-l-4 border-l-emerald-400 hover:bg-black/45 transition-colors cursor-pointer"
                          >
                            <div className="text-[10px] font-bold text-emerald-300 truncate">
                              {msg.replyTo.senderId === userSession.id ? 'You' : msg.replyTo.senderName}
                            </div>
                            <div className="text-[11px] text-slate-300 truncate">{msg.replyTo.text}</div>
                          </button>
                        )}

                        {/* Message Body */}
                        {msg.isDeletedForEveryone ? (
                          <div className="flex items-center gap-1.5 italic text-slate-300/80 py-0.5">
                            <Ban className="w-3.5 h-3.5 text-slate-400" />
                            <span>This message was deleted</span>
                          </div>
                        ) : (
                          <>
                            {msg.text && <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>}

                            {msg.type === 'image' && msg.mediaUrl && (
                              <div className="space-y-1.5 mt-1">
                                <button
                                  type="button"
                                  onClick={() => setLightboxImage({ url: msg.mediaUrl!, caption: msg.caption })}
                                  className="block rounded-xl overflow-hidden border-2 border-white/20 cursor-pointer"
                                >
                                  <img src={msg.mediaUrl} alt="Shared photo" className="max-h-64 object-cover" />
                                </button>
                                {msg.caption && <p className="text-xs pt-0.5">{msg.caption}</p>}
                              </div>
                            )}

                            {msg.type === 'video' && msg.mediaUrl && (
                              <div className="space-y-1.5 mt-1">
                                <video
                                  src={msg.mediaUrl}
                                  controls
                                  className="max-h-60 rounded-xl border-2 border-white/20 bg-black"
                                />
                                {msg.caption && <p className="text-xs pt-0.5">{msg.caption}</p>}
                              </div>
                            )}

                            {msg.type === 'document' && (
                              <div className="flex items-center justify-between gap-3 p-2.5 mt-1 rounded-xl bg-black/35 border border-white/15 min-w-[210px]">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <FileText className="w-6 h-6 text-amber-300 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-xs truncate">{msg.mediaName || 'Document.pdf'}</div>
                                    <div className="text-[10px] text-slate-400">{msg.mediaSize || 'File'}</div>
                                  </div>
                                </div>
                                {msg.mediaUrl && (
                                  <a
                                    href={msg.mediaUrl}
                                    download={msg.mediaName || 'document'}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
                                    title="Download document"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            )}

                            {msg.type === 'voice' && (
                              <div className="flex items-center gap-2.5 p-2 mt-1 rounded-xl bg-black/30 border border-white/15 min-w-[215px]">
                                <button
                                  type="button"
                                  onClick={() => toggleVoicePlayback(msg)}
                                  className="w-8 h-8 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                                >
                                  {playingAudioId === msg.id ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                                </button>
                                <div className="flex-1 space-y-1">
                                  <div className="flex items-center gap-0.5 h-4">
                                    {(msg.waveform || [30, 70, 45, 90, 60, 40, 80, 50, 72, 48]).map((h, i) => (
                                      <span
                                        key={i}
                                        className={`w-1 rounded-full transition-all ${
                                          playingAudioId === msg.id ? 'bg-emerald-400 animate-pulse' : 'bg-slate-400'
                                        }`}
                                        style={{ height: `${h}%` }}
                                      />
                                    ))}
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-slate-300 font-mono">
                                    <span>{msg.duration || '0:05'}</span>
                                    <button
                                      type="button"
                                      onClick={cyclePlaybackRate}
                                      className="px-1.5 py-0.2 rounded bg-white/10 hover:bg-white/20 text-[9px] font-bold cursor-pointer"
                                      title="Playback speed"
                                    >
                                      {audioPlaybackRate}x
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </>
                        )}

                        {/* Message Meta Footer: Star + Edited + Time + WhatsApp Ticks */}
                        <div className="flex items-center justify-end gap-1.5 mt-1 text-[9px] text-white/75 font-mono">
                          {isStarred && <Star className="w-2.5 h-2.5 text-amber-300 fill-amber-300" />}
                          {msg.isEdited && !msg.isDeletedForEveryone && <span className="italic">Edited</span>}
                          <span>{msg.timestamp}</span>
                          {isMe && !msg.isDeletedForEveryone && (
                            msg.status === 'read' ? (
                              <span title="Read" className="inline-flex items-center">
                                <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                              </span>
                            ) : msg.status === 'delivered' ? (
                              <span title="Delivered" className="inline-flex items-center">
                                <CheckCheck className="w-3.5 h-3.5 text-slate-300" />
                              </span>
                            ) : (
                              <span title="Sent" className="inline-flex items-center">
                                <Check className="w-3.5 h-3.5 text-slate-300" />
                              </span>
                            )
                          )}
                        </div>

                        {/* Floating WhatsApp Hover Action Trigger */}
                        {!msg.isDeletedForEveryone && (
                          <button
                            type="button"
                            onClick={() => setActiveActionMsgId(activeActionMsgId === msg.id ? null : msg.id)}
                            className={`absolute top-1 ${
                              isMe ? '-left-7' : '-right-7'
                            } p-1 rounded-full bg-slate-900/90 border border-slate-700 text-slate-300 hover:text-white opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-md`}
                            title="Message actions"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* WhatsApp Context Popover (React, Reply, Forward, Copy, Star, Edit, Delete) */}
                        {activeActionMsgId === msg.id && !msg.isDeletedForEveryone && (
                          <div
                            className={`absolute z-30 top-8 ${
                              isMe ? 'right-0' : 'left-0'
                            } w-48 rounded-xl bg-slate-950/95 border-2 border-sky-400/45 shadow-[0_14px_34px_rgba(0,0,0,0.9)] p-1.5 space-y-1 backdrop-blur-xl`}
                          >
                            {/* Quick Emoji Reaction Strip */}
                            <div className="flex items-center justify-between px-1 py-1 border-b border-slate-800">
                              {QUICK_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleToggleReaction(msg, emoji)}
                                  className="text-sm hover:scale-125 transition-transform cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setReplyingTo({
                                  id: msg.id,
                                  senderId: msg.senderId,
                                  senderName: msg.senderName,
                                  text: msg.text || msg.caption || msg.mediaName || `[${msg.type}]`,
                                  type: msg.type,
                                });
                                setEditingMessage(null);
                                setActiveActionMsgId(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                            >
                              <Reply className="w-3.5 h-3.5 text-sky-400" /> Reply
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setForwardSourceMsg(msg);
                                setActiveActionMsgId(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                            >
                              <Forward className="w-3.5 h-3.5 text-emerald-400" /> Forward
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-400" /> Copy
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleStar(msg)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                            >
                              <Star className={`w-3.5 h-3.5 ${isStarred ? 'text-amber-400 fill-amber-400' : 'text-amber-400'}`} />
                              {isStarred ? 'Unstar' : 'Star'}
                            </button>

                            {isMe && msg.type === 'text' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMessage(msg);
                                  setTextInput(msg.text || '');
                                  setReplyingTo(null);
                                  setActiveActionMsgId(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-sky-300" /> Edit
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setDeleteDialogMsg(msg);
                                setActiveActionMsgId(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-rose-300 hover:bg-rose-950/60 flex items-center gap-2 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-400" /> Delete
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Emoji Reactions Pills */}
                      {msg.reactions && msg.reactions.length > 0 && !msg.isDeletedForEveryone && (
                        <div className="flex flex-wrap items-center gap-1 mt-1 px-1">
                          {msg.reactions.map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => handleToggleReaction(msg, r.emoji)}
                              className={`px-2 py-0.5 rounded-full text-[11px] border flex items-center gap-1 cursor-pointer transition-colors ${
                                r.byMe
                                  ? 'bg-sky-900/80 border-sky-400/70 text-white'
                                  : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              <span>{r.emoji}</span>
                              {r.count > 1 && <span className="text-[10px] font-mono">{r.count}</span>}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Reply / Edit Banner */}
          {(replyingTo || editingMessage) && (
            <div className="px-4 py-2 border-t-2 border-sky-400/25 bg-slate-950/90 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0 border-l-4 border-l-emerald-400 pl-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-emerald-400">
                    {editingMessage
                      ? 'Editing message'
                      : `Replying to ${replyingTo?.senderId === userSession.id ? 'yourself' : replyingTo?.senderName}`}
                  </div>
                  <div className="text-xs text-slate-300 truncate max-w-md">
                    {editingMessage ? editingMessage.text : replyingTo?.text}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReplyingTo(null);
                  setEditingMessage(null);
                  if (editingMessage) setTextInput('');
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Pending Attachment Preview */}
          {pendingFile && (
            <div className="p-3 border-t-2 border-sky-400/25 bg-slate-950/95 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {pendingFile.type === 'image' ? (
                  <img src={pendingFile.previewUrl} alt="Preview" className="w-11 h-11 rounded-lg object-cover border border-white/20" />
                ) : pendingFile.type === 'video' ? (
                  <Video className="w-8 h-8 text-sky-400 shrink-0" />
                ) : (
                  <FileText className="w-8 h-8 text-amber-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate max-w-xs">{pendingFile.name}</div>
                  <div className="text-[10px] text-slate-400">{pendingFile.size}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingFile(null)}
                className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Voice Recording Bar or WhatsApp Composer Tray */}
          {isRecording ? (
            <div className="p-3 border-t-2 border-rose-500/45 bg-rose-950/70 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 text-rose-200 text-xs font-mono">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
                <span>Recording voice note... {formatTimer(recordingSeconds)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelRecording}
                  className="px-3 py-1.5 rounded-lg text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={stopRecordingAndSend}
                  className="px-3 py-1.5 rounded-lg text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 border border-emerald-400/50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Send Voice
                </button>
              </div>
            </div>
          ) : (
            activeConversation && (
              <div className="p-3 m2-whatsapp-tray flex items-center gap-2 shrink-0">
                {/* Emoji Picker */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowEmojiPicker(!showEmojiPicker);
                      setShowAttachmentMenu(false);
                    }}
                    className="p-2 text-slate-300 hover:text-amber-400 hover:bg-slate-800/80 rounded-xl transition-colors cursor-pointer"
                    title="Emoji"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  {showEmojiPicker && (
                    <div className="absolute bottom-12 left-0 p-2.5 rounded-xl bg-slate-950 border-2 border-sky-400/40 grid grid-cols-6 gap-1 shadow-2xl z-30 w-60">
                      {EMOJI_LIST.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            handleInputChange(textInput + emoji);
                            setShowEmojiPicker(false);
                          }}
                          className="p-1.5 text-base hover:bg-slate-800 rounded-lg cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Attachment Menu */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachmentMenu(!showAttachmentMenu);
                      setShowEmojiPicker(false);
                    }}
                    className="p-2 text-slate-300 hover:text-sky-400 hover:bg-slate-800/80 rounded-xl transition-colors cursor-pointer"
                    title="Attach file"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  {showAttachmentMenu && (
                    <div className="absolute bottom-12 left-0 p-2 rounded-xl bg-slate-950 border-2 border-sky-400/40 space-y-1 shadow-2xl z-30 min-w-[175px]">
                      <button
                        type="button"
                        onClick={() => {
                          imageVideoInputRef.current?.click();
                          setShowAttachmentMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-slate-800 flex items-center gap-2 text-slate-200 cursor-pointer"
                      >
                        <ImageIcon className="w-4 h-4 text-sky-400" /> Photo or Video
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          docInputRef.current?.click();
                          setShowAttachmentMenu(false);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs hover:bg-slate-800 flex items-center gap-2 text-slate-200 cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-amber-400" /> Document
                      </button>
                    </div>
                  )}
                  <input
                    type="file"
                    ref={imageVideoInputRef}
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const isVideo = file.type.startsWith('video/');
                      setPendingFile({
                        type: isVideo ? 'video' : 'image',
                        file,
                        previewUrl: URL.createObjectURL(file),
                        name: file.name,
                        size: `${(file.size / 1024).toFixed(1)} KB`,
                      });
                      e.target.value = '';
                    }}
                  />
                  <input
                    type="file"
                    ref={docInputRef}
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setPendingFile({
                        type: 'document',
                        file,
                        previewUrl: URL.createObjectURL(file),
                        name: file.name,
                        size: `${(file.size / 1024).toFixed(1)} KB`,
                      });
                      e.target.value = '';
                    }}
                  />
                </div>

                {/* Message Input Box */}
                <input
                  type="text"
                  placeholder={
                    editingMessage
                      ? 'Edit your message...'
                      : activeConversation.type === 'group'
                      ? 'Message School Chat Group...'
                      : otherParticipant
                      ? `Message ${otherParticipant.fullName}...`
                      : 'Type a message...'
                  }
                  value={textInput}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  className="flex-1 text-xs px-3.5 py-2.5 rounded-xl m2-glass-input text-white placeholder:text-slate-500 focus:outline-none"
                />

                {/* Send or Voice Note Mic Button */}
                {textInput.trim() || pendingFile || editingMessage ? (
                  <button
                    type="button"
                    onClick={() => handleSendMessage()}
                    className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-emerald-300/50 shadow-[0_6px_18px_rgba(16,185,129,0.35)] transition-all cursor-pointer"
                    title={editingMessage ? 'Save edited message' : 'Send message'}
                  >
                    <Send className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRecording}
                    title="Record voice note"
                    className="p-2.5 rounded-xl bg-slate-900 border-2 border-sky-400/40 hover:border-emerald-400 text-emerald-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}
              </div>
            )
          )}
        </section>

        {/* WHATSAPP CONTACT / GROUP INFO & SHARED MEDIA / STARRED DRAWER */}
        {showInfoDrawer && activeConversation && (activeConversation.type === 'group' || otherParticipant) && (
          <aside className="w-full md:w-80 border-l-2 border-sky-400/30 bg-slate-950/95 backdrop-blur-xl flex flex-col shrink-0 z-20 absolute md:static inset-0">
            <div className="h-16 px-4 border-b-2 border-sky-400/20 flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <Info className="w-4 h-4 text-sky-400" />
                {activeConversation.type === 'group' ? 'School Group Info' : 'Contact Info'}
              </span>
              <button
                type="button"
                onClick={() => setShowInfoDrawer(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex border-b border-slate-800 text-[11px] font-semibold">
              {(['overview', 'media', 'starred'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setInfoDrawerTab(tab)}
                  className={`flex-1 py-2.5 capitalize cursor-pointer ${
                    infoDrawerTab === tab ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'media'
                    ? `Media (${sharedMediaMessages.length})`
                    : tab === 'starred'
                    ? `Starred (${starredMessages.length})`
                    : 'Overview'}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {infoDrawerTab === 'overview' && (
                <>
                  {activeConversation.type === 'group' ? (
                    <div className="space-y-3 pb-3 border-b border-slate-800">
                      <div className="text-center space-y-2">
                        <div className="w-16 h-16 rounded-full bg-emerald-950/80 border-2 border-emerald-400/50 text-emerald-300 flex items-center justify-center mx-auto shadow-lg">
                          <Users className="w-7 h-7" />
                        </div>
                        <h4 className="text-sm font-bold text-white">
                          {activeConversation.groupName || `${activeTenant.name} · School Chat Group`}
                        </h4>
                        <div className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-300 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700">
                          <Building2 className="w-3 h-3 text-sky-400" />
                          {activeConversation.tenantId}
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-2">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          Members ({activeConversation.participants.length})
                        </div>
                        {activeConversation.participants.map((member) => (
                          <div
                            key={member.id}
                            className="p-2 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span>{member.avatar || '👤'}</span>
                              <span className="text-slate-100 truncate font-medium">{member.fullName}</span>
                            </div>
                            <span className="text-[10px] font-mono text-sky-300 capitalize shrink-0">
                              {member.role.replace('_', ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    otherParticipant && (
                      <div className="text-center space-y-2 pb-3 border-b border-slate-800">
                        <div className="w-16 h-16 rounded-full bg-slate-900 border-2 border-sky-400/40 flex items-center justify-center text-3xl mx-auto shadow-lg">
                          {otherParticipant.avatar || '👤'}
                        </div>
                        <h4 className="text-sm font-bold text-white">{otherParticipant.fullName}</h4>
                        <div className="text-xs text-sky-300 capitalize">{otherParticipant.role.replace('_', ' ')}</div>
                        <div className="text-[11px] text-slate-400">
                          {otherContactMeta?.statusText || otherContactMeta?.responsibilityLabel || activeTenant.name}
                        </div>
                        <div className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-300 bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-700">
                          <Building2 className="w-3 h-3 text-sky-400" />
                          {otherParticipant.tenantId}
                        </div>
                      </div>
                    )
                  )}

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        const pinnedNow = chatEngine.togglePinConversation(activeConversation.id, userSession);
                        fetch(`/api/chat/conversations/${activeConversation.id}/pin`, {
                          method: 'POST',
                          headers: { 'X-CSRF-Token': getCsrfToken() },
                        }).catch(() => {});
                        showToast(pinnedNow ? 'Chat pinned to top' : 'Chat unpinned');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border-2 border-slate-800 text-xs text-slate-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Pin className="w-4 h-4 text-sky-400" /> {isPinned ? 'Unpin Chat' : 'Pin Chat'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{isPinned ? 'Pinned' : 'Off'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const mutedNow = chatEngine.toggleMuteConversation(activeConversation.id, userSession);
                        fetch(`/api/chat/conversations/${activeConversation.id}/mute`, {
                          method: 'POST',
                          headers: { 'X-CSRF-Token': getCsrfToken() },
                        }).catch(() => {});
                        showToast(mutedNow ? 'Notifications muted' : 'Notifications unmuted');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border-2 border-slate-800 text-xs text-slate-200 flex items-center justify-between cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <VolumeX className="w-4 h-4 text-amber-400" /> {isMuted ? 'Unmute Notifications' : 'Mute Notifications'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">{isMuted ? 'Muted' : 'On'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        chatEngine.clearConversationForUser(activeConversation.id, userSession);
                        fetch(`/api/chat/conversations/${activeConversation.id}/clear`, {
                          method: 'POST',
                          headers: { 'X-CSRF-Token': getCsrfToken() },
                        }).catch(() => {});
                        showToast('Chat messages cleared for your view');
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border-2 border-rose-500/35 text-xs text-rose-200 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-rose-400" /> Clear Chat
                    </button>
                  </div>
                </>
              )}

              {infoDrawerTab === 'media' && (
                <div className="space-y-2">
                  {sharedMediaMessages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6">No media or documents shared yet.</p>
                  ) : (
                    sharedMediaMessages.map((m) => (
                      <div key={m.id} className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">{m.mediaName || m.type}</div>
                          <div className="text-[10px] text-slate-400">{m.timestamp}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => scrollToMessage(m.id)}
                          className="text-[10px] text-sky-400 hover:underline shrink-0 cursor-pointer"
                        >
                          Jump
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {infoDrawerTab === 'starred' && (
                <div className="space-y-2">
                  {starredMessages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6">No starred messages in this chat.</p>
                  ) : (
                    starredMessages.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => scrollToMessage(m.id)}
                        className="w-full text-left p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-amber-500/30 space-y-1 cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[10px] text-amber-300">
                          <span className="font-semibold">{m.senderName}</span>
                          <span>{m.timestamp}</span>
                        </div>
                        <p className="text-xs text-slate-200 truncate">{m.text || m.caption || m.mediaName}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* FORWARD MESSAGE MODAL */}
      {forwardSourceMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="m2-glass-card rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Forward className="w-4 h-4 text-emerald-400" /> Forward Message To
              </h4>
              <button
                type="button"
                onClick={() => setForwardSourceMsg(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs text-slate-300 truncate">
              "{forwardSourceMsg.text || forwardSourceMsg.caption || forwardSourceMsg.mediaName}"
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1.5">
              {eligibleContacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => handleForwardToContact(contact)}
                  className="w-full text-left p-2.5 rounded-xl bg-slate-900/70 hover:bg-emerald-950/50 border-2 border-slate-800 hover:border-emerald-400/50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg">{contact.avatar}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{contact.fullName}</div>
                      <div className="text-[10px] text-slate-400 capitalize">{contact.role.replace('_', ' ')}</div>
                    </div>
                  </div>
                  <Send className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* DELETE MESSAGE MODAL (Delete for Me vs Delete for Everyone) */}
      {deleteDialogMsg && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="m2-glass-card rounded-2xl max-w-sm w-full p-5 space-y-4">
            <h4 className="text-sm font-bold text-white">Delete Message?</h4>
            <p className="text-xs text-slate-300">
              Choose whether to remove this message only from your view or for both participants.
            </p>
            <div className="flex flex-col gap-2">
              {(deleteDialogMsg.senderId === userSession.id ||
                userSession.role === 'school_admin' ||
                userSession.role === 'super_admin') && (
                <button
                  type="button"
                  onClick={() => handleDeleteMessage('for_everyone')}
                  className="w-full py-2 px-3 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold border border-rose-400/50 cursor-pointer"
                >
                  Delete for Everyone
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDeleteMessage('for_me')}
                className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-600 cursor-pointer"
              >
                Delete for Me
              </button>
              <button
                type="button"
                onClick={() => setDeleteDialogMsg(null)}
                className="w-full py-2 px-3 rounded-xl bg-transparent hover:bg-slate-900 text-slate-400 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP IMAGE LIGHTBOX MODAL */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-900 border border-slate-700 text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage.url}
            alt="Full preview"
            className="max-h-[80vh] max-w-full rounded-2xl border-2 border-white/20 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          {lightboxImage.caption && (
            <p className="text-xs text-slate-200 mt-3 bg-slate-900/90 px-4 py-2 rounded-xl border border-slate-700">
              {lightboxImage.caption}
            </p>
          )}
        </div>
      )}

      {/* WHATSAPP VOICE / VIDEO CALL OVERLAY */}
      {callState?.active && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="m2-glass-card rounded-3xl max-w-sm w-full p-7 text-center space-y-6 border-2 border-emerald-400/50">
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                {callState.mode === 'video' ? 'Video Call' : 'Voice Call'}
              </div>
              <div className="w-20 h-20 rounded-full bg-slate-900 border-2 border-emerald-400/60 flex items-center justify-center text-4xl mx-auto shadow-[0_0_30px_rgba(16,185,129,0.25)]">
                {callState.avatar}
              </div>
              <h4 className="text-base font-bold text-white">{callState.contactName}</h4>
              <p className="text-xs text-slate-400 capitalize">{callState.contactRole}</p>
              <p className="text-xs font-mono text-emerald-300 pt-1">
                {callState.status === 'ringing' ? 'Ringing...' : formatTimer(callState.seconds)}
              </p>
            </div>

            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setCallState((prev) => (prev ? { ...prev, muted: !prev.muted } : null))}
                className={`p-3.5 rounded-full border-2 transition-colors cursor-pointer ${
                  callState.muted
                    ? 'bg-amber-600 border-amber-300 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
                title={callState.muted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {callState.muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const duration = callState.seconds > 0 ? formatTimer(callState.seconds) : 'Cancelled';
                  setCallState(null);
                  showToast(`Call ended (${duration})`);
                }}
                className="p-3.5 rounded-full bg-rose-600 hover:bg-rose-500 border-2 border-rose-300/60 text-white shadow-lg cursor-pointer"
                title="End call"
              >
                <PhoneOff className="w-5 h-5" />
              </button>
              <button
                type="button"
                className="p-3.5 rounded-full bg-slate-900 border-2 border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                title="Speaker"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
