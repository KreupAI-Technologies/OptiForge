'use client';

import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Network, Users, Calendar, MessageCircle, Heart, Eye, TrendingUp, Award, Briefcase, MapPin, X, UserPlus, AlertCircle, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { HrSelfServiceService, type Alumni, type AlumniComment } from '@/services/hr-self-service.service';
import { currentActorId } from '@/lib/current-actor';
import { EmptyState } from '@/components/ui/EmptyState';

interface AlumniEvent {
  id: string;
  title: string;
  type: 'meetup' | 'webinar' | 'workshop' | 'reunion' | 'networking';
  date: string;
  time: string;
  location: string;
  mode: 'online' | 'offline' | 'hybrid';
  registrations: number;
  registeredByMe: boolean;
  capacity: number;
  organizer: string;
  description: string;
  status: 'upcoming' | 'ongoing' | 'completed';
}

interface AlumniPost {
  id: string;
  author: string;
  authorDesignation: string;
  authorCompany: string;
  timestamp: string;
  content: string;
  type: 'update' | 'achievement' | 'opportunity' | 'question';
  likes: number;
  likedByMe: boolean;
  comments: number;
}

interface Opportunity {
  id: string;
  title: string;
  company: string;
  location: string;
  jobType: string;
  experience: string;
  description: string;
  skills: string[];
  applyLink: string;
  postedBy: string;
  postedAt: string;
}

const str = (v: unknown, fallback = ''): string => (v != null ? String(v) : fallback);
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const when = (iso: unknown) => {
  const d = new Date(str(iso));
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};
const createdAt = (r: Alumni) => (r as unknown as { createdAt?: string }).createdAt;

function toEvent(r: Alumni, me: string): AlumniEvent {
  const d = (r.details ?? {}) as Record<string, unknown>;
  const registered = ids(d.registeredBy);
  return {
    id: r.id,
    title: str(d.title ?? r.name),
    type: (str(d.type) as AlumniEvent['type']) || 'meetup',
    date: str(d.date ?? r.exitDate),
    time: str(d.time),
    location: str(d.location ?? r.location),
    mode: (str(d.mode) as AlumniEvent['mode']) || 'offline',
    registrations: registered.length,
    registeredByMe: registered.includes(me),
    capacity: Number(d.capacity ?? 0),
    organizer: str(d.organizer ?? r.name),
    description: str(d.description ?? r.comments),
    status: (str(d.status) as AlumniEvent['status']) || 'upcoming',
  };
}

function toPost(r: Alumni, me: string, commentCount: number): AlumniPost {
  const d = (r.details ?? {}) as Record<string, unknown>;
  const liked = ids(d.likedBy);
  return {
    id: r.id,
    author: str(r.name, 'Member'),
    authorDesignation: str(r.currentDesignation ?? r.designation),
    authorCompany: str(r.currentCompany),
    timestamp: when(createdAt(r)),
    content: str(d.content),
    type: (str(d.type) as AlumniPost['type']) || 'update',
    likes: liked.length,
    likedByMe: liked.includes(me),
    comments: commentCount,
  };
}

function toOpportunity(r: Alumni): Opportunity {
  const d = (r.details ?? {}) as Record<string, unknown>;
  return {
    id: r.id,
    title: str(d.title),
    company: str(d.company),
    location: str(d.location),
    jobType: str(d.jobType),
    experience: str(d.experience),
    description: str(d.description),
    skills: ids(d.skills),
    applyLink: str(d.applyLink),
    postedBy: str(r.name),
    postedAt: when(createdAt(r)),
  };
}

export default function Page() {
  const { toast } = useToast();
  const [selectedTab, setSelectedTab] = useState<'feed' | 'events' | 'opportunities'>('feed');
  const [showEventDetailsModal, setShowEventDetailsModal] = useState(false);
  const [showPostJobModal, setShowPostJobModal] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<AlumniEvent | null>(null);
  const [postContent, setPostContent] = useState('');
  const [jobFormData, setJobFormData] = useState({
    title: '',
    company: '',
    location: '',
    jobType: 'full_time' as 'full_time' | 'part_time' | 'contract' | 'internship',
    experience: '',
    description: '',
    skills: '',
    applyLink: ''
  });
  const [eventRows, setEventRows] = useState<AlumniEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Comments (real, backed by /hr/alumni-comments)
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, AlumniComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentsLoading, setCommentsLoading] = useState<Record<string, boolean>>({});
  const [commentsError, setCommentsError] = useState<Record<string, string | null>>({});
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({});

  const [postRows, setPostRows] = useState<AlumniPost[]>([]);
  const [opportunityRows, setOpportunityRows] = useState<Opportunity[]>([]);
  const [memberRows, setMemberRows] = useState<Alumni[]>([]);
  const [postType, setPostType] = useState<AlumniPost['type']>('update');
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const me = currentActorId();
        const [eventsRaw, postsRaw, oppRaw, members, comments] = await Promise.all([
          HrSelfServiceService.getAlumni({ kind: 'event' }),
          HrSelfServiceService.getAlumni({ kind: 'post' }),
          HrSelfServiceService.getAlumni({ kind: 'opportunity' }),
          HrSelfServiceService.getAlumni({ kind: 'member' }),
          HrSelfServiceService.getAlumniComments().catch(() => [] as AlumniComment[]),
        ]);
        const commentCount = new Map<string, number>();
        comments.forEach((c) => commentCount.set(c.postId, (commentCount.get(c.postId) ?? 0) + 1));
        if (cancelled) return;
        setEventRows(eventsRaw.map((r) => toEvent(r, me)));
        setPostRows(postsRaw.map((r) => toPost(r, me, commentCount.get(r.id) ?? 0)));
        setOpportunityRows(oppRaw.map(toOpportunity));
        setMemberRows(members);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load the alumni network');
          setEventRows([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const posts = postRows;
  const events: AlumniEvent[] = eventRows;

  const stats = {
    totalMembers: memberRows.length,
    activeMembers: memberRows.filter((m) => (m.status ?? 'active') === 'active').length,
    upcomingEvents: events.filter(e => e.status === 'upcoming').length,
    openOpportunities: opportunityRows.length
  };

  const typeColors = {
    update: 'bg-blue-100 text-blue-700',
    achievement: 'bg-green-100 text-green-700',
    opportunity: 'bg-purple-100 text-purple-700',
    question: 'bg-orange-100 text-orange-700'
  };

  const eventTypeColors = {
    meetup: 'bg-blue-100 text-blue-700',
    webinar: 'bg-purple-100 text-purple-700',
    workshop: 'bg-green-100 text-green-700',
    reunion: 'bg-orange-100 text-orange-700',
    networking: 'bg-pink-100 text-pink-700'
  };

  const handleViewEventDetails = (event: AlumniEvent) => {
    setSelectedEvent(event);
    setShowEventDetailsModal(true);
  };

  const fail = (err: unknown, title: string) =>
    toast({ title, description: err instanceof Error ? err.message : 'Please try again', variant: 'destructive' });

  const handleRegisterEvent = async (event: AlumniEvent) => {
    setBusy(true);
    try {
      await HrSelfServiceService.registerForAlumniEvent(event.id);
      toast({ title: 'Registered', description: `You are registered for ${event.title}` });
      setShowEventDetailsModal(false);
      reload();
    } catch (err) {
      fail(err, 'Could not register');
    } finally {
      setBusy(false);
    }
  };

  const handlePostUpdate = async () => {
    if (!postContent.trim()) {
      toast({ title: 'Error', description: 'Please enter some content to post', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      await HrSelfServiceService.createAlumniPost(postContent.trim(), postType);
      setPostContent('');
      toast({ title: 'Post published', description: 'Your update is now on the alumni feed' });
      reload();
    } catch (err) {
      fail(err, 'Could not publish');
    } finally {
      setBusy(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    try {
      const row = await HrSelfServiceService.toggleAlumniLike(postId);
      const liked = ids(((row.details ?? {}) as Record<string, unknown>).likedBy);
      const me = currentActorId();
      setPostRows((rows) => rows.map((p) => (p.id === postId ? { ...p, likes: liked.length, likedByMe: liked.includes(me) } : p)));
    } catch (err) {
      fail(err, 'Could not update the like');
    }
  };

  const loadComments = async (postId: string) => {
    setCommentsLoading((s) => ({ ...s, [postId]: true }));
    setCommentsError((s) => ({ ...s, [postId]: null }));
    try {
      const rows = await HrSelfServiceService.getAlumniComments({ postId });
      setCommentsByPost((s) => ({ ...s, [postId]: rows }));
    } catch (err) {
      setCommentsError((s) => ({
        ...s,
        [postId]: err instanceof Error ? err.message : 'Failed to load comments',
      }));
    } finally {
      setCommentsLoading((s) => ({ ...s, [postId]: false }));
    }
  };

  const handleCommentPost = (postId: string) => {
    if (openComments === postId) {
      setOpenComments(null);
      return;
    }
    setOpenComments(postId);
    if (commentsByPost[postId] === undefined) {
      void loadComments(postId);
    }
  };

  const handleSubmitComment = async (postId: string) => {
    const body = (commentDrafts[postId] || '').trim();
    if (!body) {
      toast({
        title: 'Error',
        description: 'Please enter a comment',
        variant: 'destructive',
      });
      return;
    }
    setCommentSubmitting((s) => ({ ...s, [postId]: true }));
    try {
      const created = await HrSelfServiceService.createAlumniComment({ postId, body });
      setCommentsByPost((s) => ({
        ...s,
        [postId]: [...(s[postId] || []), created],
      }));
      setCommentDrafts((s) => ({ ...s, [postId]: '' }));
      toast({ title: 'Comment posted' });
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to post comment',
        variant: 'destructive',
      });
    } finally {
      setCommentSubmitting((s) => ({ ...s, [postId]: false }));
    }
  };

  const handlePostJob = async () => {
    const f = jobFormData;
    if (!f.title.trim() || !f.company.trim() || !f.description.trim()) {
      toast({ title: 'Missing details', description: 'Title, company and description are required', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      await HrSelfServiceService.createAlumniOpportunity({
        title: (f.title ?? '').trim(), company: (f.company ?? '').trim(), description: (f.description ?? '').trim(),
        ...((f.location ?? '').trim() ? { location: (f.location ?? '').trim() } : {}),
        ...(f.jobType ? { jobType: f.jobType } : {}),
        ...((f.experience ?? '').trim() ? { experience: (f.experience ?? '').trim() } : {}),
        ...((f.skills ?? '').trim() ? { skills: (f.skills ?? '').trim() } : {}),
        ...((f.applyLink ?? '').trim() ? { applyLink: (f.applyLink ?? '').trim() } : {}),
      });
      toast({ title: 'Opportunity posted', description: 'It is now listed under Opportunities' });
      reload();
    } catch (err) {
      fail(err, 'Could not post the opportunity');
      return;
    } finally {
      setBusy(false);
    }
    setShowPostJobModal(false);
    setJobFormData({
      title: '',
      company: '',
      location: '',
      jobType: 'full_time',
      experience: '',
      description: '',
      skills: '',
      applyLink: ''
    });
  };

  return (
    <div className="w-full h-full px-3 py-2">
      {/* Header */}
      <div className="mb-3">
        <h1 className="text-2xl font-bold text-gray-900">Alumni Network</h1>
        <p className="text-sm text-gray-600 mt-1">Stay connected, share experiences, and grow together</p>
      </div>

      {isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading the alumni network…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Network Size</p>
              <p className="text-2xl font-bold text-blue-900 mt-1">{stats.totalMembers}</p>
            </div>
            <Users className="h-8 w-8 text-blue-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Active Members</p>
              <p className="text-2xl font-bold text-green-900 mt-1">{stats.activeMembers}</p>
            </div>
            <TrendingUp className="h-8 w-8 text-green-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-purple-600">Upcoming Events</p>
              <p className="text-2xl font-bold text-purple-900 mt-1">{stats.upcomingEvents}</p>
            </div>
            <Calendar className="h-8 w-8 text-purple-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-orange-600">Opportunities</p>
              <p className="text-2xl font-bold text-orange-900 mt-1">{stats.openOpportunities}</p>
            </div>
            <Briefcase className="h-8 w-8 text-orange-600" />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-3">
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setSelectedTab('feed')}
            className={`flex-1 px-3 py-2 text-sm font-medium ${
              selectedTab === 'feed'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Network Feed
          </button>
          <button
            onClick={() => setSelectedTab('events')}
            className={`flex-1 px-3 py-2 text-sm font-medium ${
              selectedTab === 'events'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Events
          </button>
          <button
            onClick={() => setSelectedTab('opportunities')}
            className={`flex-1 px-3 py-2 text-sm font-medium ${
              selectedTab === 'opportunities'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Opportunities
          </button>
        </div>
      </div>

      {/* Content based on selected tab */}
      {selectedTab === 'feed' && (
        <div className="space-y-2">
          {/* Create Post */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <textarea
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Share an update with the alumni network..."
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows={3}
            />
            <div className="flex justify-end gap-2 mt-3">
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as AlumniPost['type'])}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                aria-label="Post type"
              >
                <option value="update">Update</option>
                <option value="achievement">Achievement</option>
                <option value="opportunity">Opportunity</option>
                <option value="question">Question</option>
              </select>
              <button
                onClick={handlePostUpdate}
                disabled={busy}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                Post Update
              </button>
            </div>
          </div>

          {/* Posts Feed */}
          {posts.length === 0 && !isLoading && (
            <EmptyState
              icon={Network}
              title="No network posts yet"
              description="Share the first update with the alumni network."
            />
          )}
          {posts.map(post => (
            <div key={post.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
              {/* Post Header */}
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-start gap-3">
                  <div className="h-12 w-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-white font-bold">
                    {(post.author ?? '').split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{post.author}</h3>
                    <p className="text-sm text-gray-600">{post.authorDesignation} at {post.authorCompany}</p>
                    <p className="text-xs text-gray-500 mt-1">{post.timestamp}</p>
                  </div>
                </div>
                <span className={`px-3 py-1 text-xs font-semibold rounded-full ${typeColors[post.type]}`}>
                  {(post.type ?? '').charAt(0).toUpperCase() + (post.type ?? '').slice(1)}
                </span>
              </div>

              {/* Post Content */}
              <p className="text-gray-800 mb-2">{post.content}</p>

              {/* Post Actions */}
              <div className="flex items-center gap-3 pt-4 border-t border-gray-200">
                <button
                  onClick={() => handleLikePost(post.id)}
                  className={`flex items-center gap-2 transition-colors ${post.likedByMe ? 'text-red-600' : 'text-gray-600 hover:text-red-600'}`}
                  aria-pressed={post.likedByMe}
                >
                  <Heart className={`h-5 w-5 ${post.likedByMe ? 'fill-current' : ''}`} />
                  <span className="text-sm font-medium">{post.likes}</span>
                </button>
                <button
                  onClick={() => handleCommentPost(post.id)}
                  className={`flex items-center gap-2 transition-colors ${
                    openComments === post.id ? 'text-blue-600' : 'text-gray-600 hover:text-blue-600'
                  }`}
                >
                  <MessageCircle className="h-5 w-5" />
                  <span className="text-sm font-medium">
                    {commentsByPost[post.id] !== undefined
                      ? commentsByPost[post.id].length
                      : post.comments}
                  </span>
                </button>
              </div>

              {/* Comments section (real, backed by /hr/alumni-comments) */}
              {openComments === post.id && (
                <div className="mt-3 pt-3 border-t border-gray-200 space-y-3">
                  {commentsLoading[post.id] && (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600" />
                      Loading comments…
                    </div>
                  )}
                  {commentsError[post.id] && !commentsLoading[post.id] && (
                    <div className="flex items-center gap-2 text-sm text-red-600">
                      <AlertCircle className="h-4 w-4" />
                      {commentsError[post.id]}
                    </div>
                  )}
                  {!commentsLoading[post.id] &&
                    !commentsError[post.id] &&
                    (commentsByPost[post.id]?.length ?? 0) === 0 && (
                      <p className="text-sm text-gray-500">No comments yet. Be the first to comment.</p>
                    )}
                  {(commentsByPost[post.id] || []).map((c) => (
                    <div key={c.id} className="flex items-start gap-3">
                      <div className="h-8 w-8 flex-shrink-0 bg-gradient-to-br from-gray-400 to-gray-600 rounded-full flex items-center justify-center text-white text-xs font-bold">
                        {(c.authorName || 'A').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 bg-gray-50 rounded-lg px-3 py-2 border border-gray-100">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-gray-900">
                            {c.authorName || 'Alumnus'}
                          </span>
                          {c.createdAt && (
                            <span className="text-xs text-gray-400">
                              {dateTimeText(c.createdAt)}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-800 mt-1 whitespace-pre-wrap">{c.body}</p>
                      </div>
                    </div>
                  ))}

                  {/* Add comment */}
                  <div className="flex items-start gap-2">
                    <textarea
                      value={commentDrafts[post.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((s) => ({ ...s, [post.id]: e.target.value }))
                      }
                      placeholder="Write a comment…"
                      rows={2}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                    />
                    <button
                      onClick={() => handleSubmitComment(post.id)}
                      disabled={commentSubmitting[post.id]}
                      className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1 text-sm"
                    >
                      <Send className="h-4 w-4" />
                      {commentSubmitting[post.id] ? 'Posting…' : 'Post'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {selectedTab === 'events' && events.length === 0 && !isLoading && (
        <EmptyState
          icon={Calendar}
          title="No events yet"
          description="Upcoming alumni events will appear here once scheduled."
        />
      )}

      {selectedTab === 'events' && events.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {events.map(event => (
            <div key={event.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
              <div className="flex items-start justify-between mb-2">
                <span className={`px-3 py-1 text-xs font-semibold rounded-full ${eventTypeColors[event.type]}`}>
                  {event.type.charAt(0).toUpperCase() + event.type.slice(1)}
                </span>
                <span className={`px-3 py-1 text-xs font-semibold rounded-full ${
                  event.mode === 'online' ? 'bg-blue-100 text-blue-700' :
                  event.mode === 'offline' ? 'bg-green-100 text-green-700' :
                  'bg-purple-100 text-purple-700'
                }`}>
                  {event.mode.charAt(0).toUpperCase() + event.mode.slice(1)}
                </span>
              </div>

              <h3 className="text-lg font-bold text-gray-900 mb-2">{event.title}</h3>
              <p className="text-sm text-gray-600 mb-2">{event.description}</p>

              <div className="space-y-2 mb-2">
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <Calendar className="h-4 w-4 text-gray-400" />
                  {event.date} at {event.time}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <MapPin className="h-4 w-4 text-gray-400" />
                  {event.location}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-700">
                  <Users className="h-4 w-4 text-gray-400" />
                  {event.registrations}{event.capacity > 0 ? `/${event.capacity}` : ''} registered
                </div>
              </div>

              <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                <div
                  className="bg-blue-600 h-2 rounded-full"
                  style={{ width: `${event.capacity > 0 ? Math.min(100, (event.registrations / event.capacity) * 100) : 0}%` }}
                />
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => handleViewEventDetails(event)}
                  className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center justify-center gap-2"
                >
                  <Eye className="h-4 w-4" />
                  View Details
                </button>
                <button
                  onClick={() => handleRegisterEvent(event)}
                  disabled={busy || event.registeredByMe || event.status === 'completed' || (event.capacity > 0 && event.registrations >= event.capacity)}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium disabled:opacity-50"
                >
                  {event.registeredByMe ? 'Registered' : event.capacity > 0 && event.registrations >= event.capacity ? 'Full' : 'Register Now'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedTab === 'opportunities' && (
        <div className="space-y-2">
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-600">Job opportunities shared within the alumni network</p>
            <button
              onClick={() => setShowPostJobModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2"
            >
              <UserPlus className="h-4 w-4" />
              Post an Opportunity
            </button>
          </div>
          {opportunityRows.length === 0 && !isLoading && (
            <EmptyState icon={Briefcase} title="No opportunities yet" description="Post a role your team is hiring for." />
          )}
          {opportunityRows.map((o) => (
            <div key={o.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <h3 className="font-semibold text-gray-900">{o.title}</h3>
                  <p className="text-sm text-gray-600">
                    {[o.company, o.location, (o.jobType ?? '').replace('_', ' '), o.experience].filter(Boolean).join(' \u00b7 ')}
                  </p>
                </div>
                {o.applyLink && (
                  <a href={o.applyLink} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 whitespace-nowrap">
                    Apply
                  </a>
                )}
              </div>
              <p className="text-sm text-gray-800 mt-2 whitespace-pre-line">{o.description}</p>
              {(o.skills ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {(o.skills ?? []).map((sk) => <span key={sk} className="px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded">{sk}</span>)}
                </div>
              )}
              <p className="text-xs text-gray-500 mt-2">Posted by {o.postedBy}{o.postedAt ? `, ${o.postedAt}` : ''}</p>
            </div>
          ))}
        </div>
      )}

      {/* Event Details Modal */}
      {showEventDetailsModal && selectedEvent && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-gradient-to-r from-purple-600 to-indigo-600 text-white px-3 py-2 flex items-center justify-between rounded-t-lg">
              <div>
                <h2 className="text-xl font-bold">{selectedEvent.title}</h2>
                <p className="text-sm text-purple-100 mt-1">Event Details</p>
              </div>
              <button
                onClick={() => setShowEventDetailsModal(false)}
                className="text-white hover:bg-white/20 rounded-lg p-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-3">
              {/* Event Type and Mode */}
              <div className="flex items-center gap-3">
                <span className={`px-4 py-2 text-sm font-semibold rounded-full ${eventTypeColors[selectedEvent.type]}`}>
                  {(selectedEvent.type ?? '').charAt(0).toUpperCase() + (selectedEvent.type ?? '').slice(1)}
                </span>
                <span className={`px-4 py-2 text-sm font-semibold rounded-full ${
                  selectedEvent.mode === 'online' ? 'bg-blue-100 text-blue-700' :
                  selectedEvent.mode === 'offline' ? 'bg-green-100 text-green-700' :
                  'bg-purple-100 text-purple-700'
                }`}>
                  {(selectedEvent.mode ?? '').charAt(0).toUpperCase() + (selectedEvent.mode ?? '').slice(1)}
                </span>
                <span className={`px-4 py-2 text-sm font-semibold rounded-full ${
                  selectedEvent.status === 'upcoming' ? 'bg-yellow-100 text-yellow-700' :
                  selectedEvent.status === 'ongoing' ? 'bg-green-100 text-green-700' :
                  'bg-gray-100 text-gray-700'
                }`}>
                  {(selectedEvent.status ?? '').charAt(0).toUpperCase() + (selectedEvent.status ?? '').slice(1)}
                </span>
              </div>

              {/* Event Description */}
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="font-bold text-gray-900 mb-2">About This Event</h3>
                <p className="text-gray-700">{selectedEvent.description}</p>
              </div>

              {/* Event Details Grid */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                  <div className="flex items-start gap-3">
                    <Calendar className="h-5 w-5 text-blue-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-blue-600">Date & Time</p>
                      <p className="font-semibold text-blue-900">{selectedEvent.date}</p>
                      <p className="text-sm text-blue-700">{selectedEvent.time}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-green-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-green-600">Location</p>
                      <p className="font-semibold text-green-900">{selectedEvent.location}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                  <div className="flex items-start gap-3">
                    <Users className="h-5 w-5 text-purple-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-purple-600">Registrations</p>
                      <p className="font-semibold text-purple-900">
                        {selectedEvent.registrations} / {selectedEvent.capacity}
                      </p>
                      <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                        <div
                          className="bg-purple-600 h-2 rounded-full"
                          style={{ width: `${(selectedEvent.registrations / selectedEvent.capacity) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
                  <div className="flex items-start gap-3">
                    <Briefcase className="h-5 w-5 text-orange-600 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-orange-600">Organized By</p>
                      <p className="font-semibold text-orange-900">{selectedEvent.organizer}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Registration Info */}
              {(selectedEvent.capacity === 0 || selectedEvent.registrations < selectedEvent.capacity) && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                  <div className="flex items-start gap-3">
                    <Users className="h-5 w-5 text-green-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-green-900 mb-1">Seats Available</p>
                      <p className="text-sm text-green-800">
                        {selectedEvent.capacity > 0 ? `${selectedEvent.capacity - selectedEvent.registrations} seats remaining. ` : 'No seat limit. '}{selectedEvent.registeredByMe ? 'You are registered.' : 'Register to confirm your participation.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {selectedEvent.capacity > 0 && selectedEvent.registrations >= selectedEvent.capacity && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                  <div className="flex items-start gap-3">
                    <Users className="h-5 w-5 text-red-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-red-900 mb-1">Event Full</p>
                      <p className="text-sm text-red-800">
                        This event has reached maximum capacity.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-gray-50 px-3 py-2 flex justify-end gap-3 rounded-b-lg border-t">
              <button
                onClick={() => setShowEventDetailsModal(false)}
                className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-medium"
              >
                Close
              </button>
              {!selectedEvent.registeredByMe && selectedEvent.status !== 'completed' &&
                (selectedEvent.capacity === 0 || selectedEvent.registrations < selectedEvent.capacity) && (
                <button
                  onClick={() => handleRegisterEvent(selectedEvent)}
                  disabled={busy}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Register for Event
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Post Job Modal */}
      {showPostJobModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-3 py-2 flex items-center justify-between rounded-t-lg">
              <div>
                <h2 className="text-xl font-bold">Post Job Opportunity</h2>
                <p className="text-sm text-blue-100 mt-1">Share opportunities with the alumni network</p>
              </div>
              <button
                onClick={() => setShowPostJobModal(false)}
                className="text-white hover:bg-white/20 rounded-lg p-2"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Job Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={jobFormData.title}
                    onChange={(e) => setJobFormData({...jobFormData, title: e.target.value})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="e.g., Senior Production Manager"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Company <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={jobFormData.company}
                    onChange={(e) => setJobFormData({...jobFormData, company: e.target.value})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="e.g., Tata Motors"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Location <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={jobFormData.location}
                    onChange={(e) => setJobFormData({...jobFormData, location: e.target.value})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="e.g., Pune, Maharashtra"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Job Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={jobFormData.jobType}
                    onChange={(e) => setJobFormData({...jobFormData, jobType: e.target.value as any})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  >
                    <option value="full_time">Full Time</option>
                    <option value="part_time">Part Time</option>
                    <option value="contract">Contract</option>
                    <option value="internship">Internship</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Experience Required <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={jobFormData.experience}
                  onChange={(e) => setJobFormData({...jobFormData, experience: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="e.g., 5-7 years"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Job Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={jobFormData.description}
                  onChange={(e) => setJobFormData({...jobFormData, description: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows={4}
                  placeholder="Describe the role, responsibilities, and requirements..."
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Required Skills <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={jobFormData.skills}
                  onChange={(e) => setJobFormData({...jobFormData, skills: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="e.g., Lean Manufacturing, Six Sigma, AutoCAD"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Separate multiple skills with commas</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Application Link <span className="text-red-500">*</span>
                </label>
                <input
                  type="url"
                  value={jobFormData.applyLink}
                  onChange={(e) => setJobFormData({...jobFormData, applyLink: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="https://..."
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Link where candidates can apply</p>
              </div>

              {/* Info Box */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-start gap-3">
                  <Briefcase className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900 mb-1">Posting Guidelines</p>
                    <ul className="text-sm text-blue-800 space-y-1">
                      <li>• Only post legitimate job opportunities</li>
                      <li>• Provide accurate and complete information</li>
                      <li>• Include a direct application link</li>
                      <li>• Posts will be visible to all alumni network members</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-gray-50 px-3 py-2 flex justify-end gap-3 rounded-b-lg border-t">
              <button
                onClick={() => setShowPostJobModal(false)}
                className="px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handlePostJob}
                disabled={busy}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2"
              >
                <UserPlus className="h-4 w-4" />
                Post Opportunity
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
