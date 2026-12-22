'use client';

import React, { useState, useEffect, useRef } from 'react';

// Types
export type ChannelType = 'project' | 'work_order' | 'team' | 'direct' | 'announcement';
export type MessageType = 'text' | 'file' | 'image' | 'system' | 'mention';
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read';

export interface ChatChannel {
  id: string;
  name: string;
  type: ChannelType;
  description?: string;
  resourceId?: string;
  participants: ChatParticipant[];
  unreadCount: number;
  lastMessage?: ChatMessage;
  isPinned: boolean;
  isMuted: boolean;
}

export interface ChatParticipant {
  id: string;
  name: string;
  avatar: string;
  role: string;
  isOnline: boolean;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  content: string;
  type: MessageType;
  status: MessageStatus;
  timestamp: Date;
  attachments?: MessageAttachment[];
  mentions?: string[];
  reactions?: MessageReaction[];
  isEdited: boolean;
  isPinned?: boolean;
  replyTo?: {
    messageId: string;
    senderName: string;
    preview: string;
  };
}

export interface MessageAttachment {
  id: string;
  name: string;
  type: 'document' | 'image' | 'drawing' | 'spreadsheet';
  size: number;
  url: string;
}

export interface MessageReaction {
  emoji: string;
  count: number;
  users: string[];
}

export interface TeamChatData {
  channels: ChatChannel[];
  messages: ChatMessage[];
}

interface TeamChatIntegrationProps {
  className?: string;
  defaultChannelId?: string;
  /** Channels and messages from /production/collaboration/team-messages. */
  data?: TeamChatData;
  /** The signed-in user; their messages are shown on the right. */
  currentUserId?: string;
  onSendMessage?: (channel: ChatChannel, content: string, replyTo?: ChatMessage) => Promise<void>;
  onToggleReaction?: (message: ChatMessage, emoji: string, reacted: boolean) => Promise<void>;
  onTogglePin?: (message: ChatMessage) => Promise<void>;
  onChannelOpen?: (channel: ChatChannel, unread: ChatMessage[]) => Promise<void>;
}

const QUICK_EMOJIS = ['👍', '✅', '👀', '⚠️', '🔧', '🎉'];

const TeamChatIntegration: React.FC<TeamChatIntegrationProps> = ({
  className = '',
  defaultChannelId,
  data,
  currentUserId = 'current-user',
  onSendMessage,
  onToggleReaction,
  onTogglePin,
  onChannelOpen,
}) => {
  const channels = data?.channels ?? [];
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(defaultChannelId ?? null);
  const [newMessage, setNewMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showChannelList, setShowChannelList] = useState(true);
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const selectedChannel = channels.find(c => c.id === selectedChannelId) ?? channels[0] ?? null;
  const channelMessages = (data?.messages ?? []).filter(m => m.channelId === selectedChannel?.id);
  const messages = channelMessages.filter(m =>
    (!pinnedOnly || m.isPinned) &&
    (!messageQuery || (m.content ?? '').toLowerCase().includes(messageQuery.toLowerCase()))
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const selectedId = selectedChannel?.id;
  useEffect(() => {
    if (!selectedChannel || !onChannelOpen) return;
    const unread = channelMessages.filter(m => m.senderId !== currentUserId && m.status !== 'read');
    if (unread.length) onChannelOpen(selectedChannel, unread).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    }
  };

  const getChannelIcon = (type: ChannelType): string => {
    switch (type) {
      case 'project': return '📁';
      case 'work_order': return '📋';
      case 'team': return '👥';
      case 'direct': return '💬';
      case 'announcement': return '📢';
    }
  };

  const formatTime = (date: Date): string => {
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !selectedChannel || !onSendMessage || sending) return;
    setSending(true);
    await run(async () => {
      await onSendMessage(selectedChannel, newMessage.trim(), replyTo ?? undefined);
      setNewMessage('');
      setReplyTo(null);
    });
    setSending(false);
  };

  const filteredChannels = channels.filter(c =>
    (c.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const pinnedChannels = filteredChannels.filter(c => c.isPinned);
  const otherChannels = filteredChannels.filter(c => !c.isPinned);

  return (
    <div className={`bg-gray-50 rounded-lg overflow-hidden flex h-[600px] ${className}`}>
      {/* Channel List */}
      {showChannelList && (
        <div className="w-72 bg-white border-r border-gray-200 flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-gray-200">
            <h2 className="text-lg font-bold text-gray-800 mb-3">Messages</h2>
            <div className="relative">
              <input
                type="text"
                placeholder="Search channels..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-2 pl-9 bg-gray-100 border-0 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
              />
              <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>

          {/* Channel List */}
          <div className="flex-1 overflow-y-auto">
            {pinnedChannels.length > 0 && (
              <div className="px-3 py-2">
                <div className="text-xs font-semibold text-gray-500 uppercase mb-2">📌 Pinned</div>
                {pinnedChannels.map(channel => (
                  <button
                    key={channel.id}
                    onClick={() => setSelectedChannelId(channel.id)}
                    className={`w-full p-2 rounded-lg text-left mb-1 transition-colors ${
                      selectedChannel?.id === channel.id
                        ? 'bg-blue-50 border-l-2 border-blue-600'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{getChannelIcon(channel.type)}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-sm text-gray-800 truncate">{channel.name}</span>
                          {channel.unreadCount > 0 && (
                            <span className="bg-blue-600 text-white text-xs px-1.5 py-0.5 rounded-full">
                              {channel.unreadCount}
                            </span>
                          )}
                        </div>
                        {channel.lastMessage && (
                          <p className="text-xs text-gray-500 truncate">
                            {channel.lastMessage.senderName}: {channel.lastMessage.content}
                          </p>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="px-3 py-2">
              <div className="text-xs font-semibold text-gray-500 uppercase mb-2">Channels</div>
              {otherChannels.map(channel => (
                <button
                  key={channel.id}
                  onClick={() => setSelectedChannelId(channel.id)}
                  className={`w-full p-2 rounded-lg text-left mb-1 transition-colors ${
                    selectedChannel?.id === channel.id
                      ? 'bg-blue-50 border-l-2 border-blue-600'
                      : 'hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{getChannelIcon(channel.type)}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm text-gray-800 truncate">{channel.name}</span>
                        {channel.unreadCount > 0 && (
                          <span className="bg-blue-600 text-white text-xs px-1.5 py-0.5 rounded-full">
                            {channel.unreadCount}
                          </span>
                        )}
                      </div>
                      {channel.lastMessage && (
                        <p className="text-xs text-gray-500 truncate">
                          {channel.lastMessage.senderName}: {channel.lastMessage.content}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedChannel ? (
          <>
            {/* Chat Header */}
            <div className="p-4 bg-white border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowChannelList(!showChannelList)}
                  className="p-1 hover:bg-gray-100 rounded lg:hidden"
                >
                  <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
                <span className="text-xl">{getChannelIcon(selectedChannel.type)}</span>
                <div>
                  <h3 className="font-semibold text-gray-800">{selectedChannel.name}</h3>
                  <p className="text-xs text-gray-500">
                    {(selectedChannel.participants ?? []).length} participants •{' '}
                    {(selectedChannel.participants ?? []).filter(p => p.isOnline).length} online
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setShowMessageSearch(v => !v); setMessageQuery(''); }}
                  title="Search messages"
                  className={`p-2 rounded-lg transition-colors ${showMessageSearch ? 'bg-blue-50' : 'hover:bg-gray-100'}`}
                >
                  <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </button>
                <button
                  onClick={() => setPinnedOnly(v => !v)}
                  title={pinnedOnly ? 'Show all messages' : 'Show pinned messages only'}
                  className={`p-2 rounded-lg transition-colors text-sm ${pinnedOnly ? 'bg-amber-50' : 'hover:bg-gray-100'}`}
                >
                  📌
                </button>
              </div>
            </div>
            {showMessageSearch && (
              <div className="px-4 py-2 bg-white border-b border-gray-200">
                <input
                  type="text"
                  autoFocus
                  value={messageQuery}
                  onChange={(e) => setMessageQuery(e.target.value)}
                  placeholder="Search in this channel..."
                  className="w-full px-3 py-1.5 bg-gray-100 border-0 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
            {error && (
              <div className="px-4 py-2 bg-red-50 text-red-700 text-sm border-b border-red-200">{error}</div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-gray-50">
              {messages.length === 0 && (
                <p className="text-sm text-gray-400 text-center py-8">
                  {pinnedOnly || messageQuery ? 'No matching messages.' : 'No messages in this channel yet.'}
                </p>
              )}
              {messages.map((message, idx) => {
                const isCurrentUser = message.senderId === currentUserId;
                const showAvatar = idx === 0 || messages[idx - 1].senderId !== message.senderId;

                return (
                  <div
                    key={message.id}
                    className={`flex gap-3 ${isCurrentUser ? 'flex-row-reverse' : ''}`}
                  >
                    {showAvatar ? (
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-medium flex-shrink-0 ${
                        isCurrentUser ? 'bg-blue-500' : 'bg-gradient-to-br from-gray-400 to-gray-600'
                      }`}>
                        {message.senderAvatar}
                      </div>
                    ) : (
                      <div className="w-8 flex-shrink-0"></div>
                    )}

                    <div className={`max-w-[70%] ${isCurrentUser ? 'items-end' : 'items-start'}`}>
                      {showAvatar && (
                        <div className={`flex items-center gap-2 mb-1 ${isCurrentUser ? 'flex-row-reverse' : ''}`}>
                          <span className="font-medium text-sm text-gray-800">{message.senderName}</span>
                          <span className="text-xs text-gray-400">{formatTime(message.timestamp)}</span>
                        </div>
                      )}

                      {/* Reply Preview */}
                      {message.replyTo && (
                        <div className="mb-1 p-2 bg-gray-100 border-l-2 border-gray-300 rounded text-xs text-gray-600">
                          <span className="font-medium">{message.replyTo.senderName}</span>
                          <p className="truncate">{message.replyTo.preview}</p>
                        </div>
                      )}

                      {/* Message Content */}
                      <div className={`p-3 rounded-lg ${
                        isCurrentUser
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-gray-200 text-gray-800'
                      }`}>
                        <p className="text-sm whitespace-pre-wrap">{message.content}</p>

                        {/* Attachments */}
                        {message.attachments && (message.attachments ?? []).length > 0 && (
                          <div className="mt-2 space-y-1">
                            {(message.attachments ?? []).map(att => (
                              <a
                                key={att.id}
                                href={att.url}
                                className={`flex items-center gap-2 p-2 rounded ${
                                  isCurrentUser ? 'bg-blue-500 hover:bg-blue-400' : 'bg-gray-50 hover:bg-gray-100'
                                }`}
                              >
                                <span>📎</span>
                                <div className="flex-1 min-w-0">
                                  <div className="text-xs font-medium truncate">{att.name}</div>
                                  <div className={`text-xs ${isCurrentUser ? 'text-blue-200' : 'text-gray-400'}`}>
                                    {formatFileSize(att.size)}
                                  </div>
                                </div>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Reactions, pin and reply */}
                      <div className={`flex flex-wrap items-center gap-1 mt-1 ${isCurrentUser ? 'justify-end' : ''}`}>
                        {(message.reactions ?? []).map((reaction, rIdx) => {
                          const reacted = reaction.users.includes(currentUserId);
                          return (
                            <button
                              key={rIdx}
                              onClick={() => onToggleReaction && run(() => onToggleReaction(message, reaction.emoji, reacted))}
                              className={`flex items-center gap-1 px-2 py-0.5 border rounded-full hover:bg-gray-50 ${reacted ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200'}`}
                            >
                              <span>{reaction.emoji}</span>
                              <span className="text-xs text-gray-600">{reaction.count}</span>
                            </button>
                          );
                        })}
                        {onToggleReaction && !(message.reactions ?? []).some(r => r.emoji === '👍') && (
                          <button
                            onClick={() => run(() => onToggleReaction(message, '👍', false))}
                            title="React"
                            className="px-1.5 py-0.5 text-xs text-gray-400 hover:text-gray-700"
                          >
                            👍+
                          </button>
                        )}
                        <button
                          onClick={() => setReplyTo(message)}
                          className="px-1.5 py-0.5 text-xs text-gray-400 hover:text-gray-700"
                        >
                          Reply
                        </button>
                        {onTogglePin && (
                          <button
                            onClick={() => run(() => onTogglePin(message))}
                            className={`px-1.5 py-0.5 text-xs ${message.isPinned ? 'text-amber-600' : 'text-gray-400 hover:text-gray-700'}`}
                          >
                            {message.isPinned ? '📌 Unpin' : 'Pin'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Message Input */}
            <div className="p-4 bg-white border-t border-gray-200 relative">
              {replyTo && (
                <div className="mb-2 flex items-center justify-between p-2 bg-gray-50 border-l-2 border-blue-400 rounded text-xs text-gray-600">
                  <span className="truncate">Replying to <span className="font-medium">{replyTo.senderName}</span>: {replyTo.content}</span>
                  <button onClick={() => setReplyTo(null)} className="ml-2 text-gray-400 hover:text-gray-600">✕</button>
                </div>
              )}
              {showEmoji && (
                <div className="absolute bottom-16 right-16 bg-white border border-gray-200 rounded-lg shadow-lg p-2 flex gap-1">
                  {QUICK_EMOJIS.map(emoji => (
                    <button
                      key={emoji}
                      onClick={() => { setNewMessage(prev => prev + emoji); setShowEmoji(false); }}
                      className="p-1 text-lg hover:bg-gray-100 rounded"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder={`Message ${selectedChannel.name}...`}
                  className="flex-1 px-4 py-2 bg-gray-100 border-0 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={() => setShowEmoji(v => !v)}
                  title="Insert emoji"
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </button>
                <button
                  onClick={handleSendMessage}
                  disabled={!newMessage.trim() || sending || !onSendMessage}
                  className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center bg-gray-50">
            <div className="text-center">
              <div className="text-4xl mb-2">💬</div>
              <h3 className="text-lg font-medium text-gray-800">No channels yet</h3>
              <p className="text-sm text-gray-500">Messages sent to a channel appear here</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamChatIntegration;
