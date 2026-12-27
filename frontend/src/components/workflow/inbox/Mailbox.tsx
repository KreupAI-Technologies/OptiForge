'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlarmClock,
  AlertTriangle,
  Archive,
  ArrowLeft,
  Building2,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CornerUpLeft,
  Flag,
  Forward,
  Inbox,
  Layers,
  Mail,
  MailOpen,
  PanelBottom,
  PanelRight,
  RefreshCw,
  Search,
  Send,
  Square,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/hooks/use-toast';
import { dateTimeText } from '@/lib/date-text';
import {
  workflowInboxService,
  type InboxAction,
  type InboxCounts,
  type InboxDetail,
  type InboxFilter,
  type InboxFolder,
  type InboxItem,
  type InboxPage,
  type InboxSort,
} from '@/services/workflow-inbox.service';
import DecisionDialog from './DecisionDialog';
import MessageList from './MessageList';
import ReadingPane from './ReadingPane';
import { snoozeUntil, type SnoozeChoice } from './inbox-text';

type PanePosition = 'right' | 'bottom' | 'off';

const FOLDERS: { id: InboxFolder; name: string; icon: React.ElementType; empty: string }[] = [
  { id: 'inbox', name: 'Inbox', icon: Inbox, empty: 'Nothing is waiting for you.' },
  { id: 'snoozed', name: 'Snoozed', icon: AlarmClock, empty: 'Nothing is snoozed.' },
  { id: 'sent', name: 'My requests', icon: Send, empty: 'You have not asked for an approval yet.' },
  { id: 'done', name: 'Decided by me', icon: Archive, empty: 'You have not decided on anything yet.' },
  { id: 'queue', name: 'Company queue', icon: Building2, empty: 'The company queue is empty.' },
  { id: 'all', name: 'All approvals', icon: Layers, empty: 'There are no approvals yet.' },
];

const FILTERS: { id: InboxFilter | ''; name: string; count?: keyof InboxCounts }[] = [
  { id: '', name: 'All' },
  { id: 'unread', name: 'Unread', count: 'unread' },
  { id: 'overdue', name: 'Overdue', count: 'overdue' },
  { id: 'due-soon', name: 'Due in 24 h', count: 'dueSoon' },
  { id: 'flagged', name: 'Flagged', count: 'flagged' },
];

const PANES: { id: PanePosition; name: string; icon: React.ElementType }[] = [
  { id: 'right', name: 'Right', icon: PanelRight },
  { id: 'bottom', name: 'Bottom', icon: PanelBottom },
  { id: 'off', name: 'Off', icon: Square },
];

const DONE_WORDS: Record<InboxAction, string> = {
  approve: 'approved',
  reject: 'rejected',
  'send-back': 'sent back',
  delegate: 'delegated',
};

const PANE_KEY = 'workflow-inbox-pane';
const PAGE_SIZE = 50;
const REFRESH_MS = 60_000;

const messageOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest('input:not([type=checkbox]), textarea, select, [role=dialog], [role=menu]');

/** The workflow inbox laid out like a mail program: folders, list, reading pane. */
export default function Mailbox({ initialFolder = 'inbox' }: { initialFolder?: InboxFolder }) {
  const router = useRouter();
  const [folder, setFolder] = useState<InboxFolder>(initialFolder);
  const [filter, setFilter] = useState<InboxFilter | ''>('');
  const [sort, setSort] = useState<InboxSort>('newest');
  const [type, setType] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pane, setPane] = useState<PanePosition>('right');

  const [data, setData] = useState<InboxPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<InboxDetail | null>(null);
  const [detailError, setDetailError] = useState('');
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<{ action: InboxAction; items: InboxItem[] } | null>(null);
  const [failures, setFailures] = useState<string[]>([]);

  const lastChecked = useRef<string | null>(null);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const listBox = useRef<HTMLDivElement>(null);

  const items = data?.items ?? [];
  const counts = data?.counts;

  useEffect(() => {
    const saved = window.localStorage.getItem(PANE_KEY);
    if (saved === 'right' || saved === 'bottom' || saved === 'off') setPane(saved);
  }, []);
  const choosePane = (position: PanePosition) => {
    setPane(position);
    window.localStorage.setItem(PANE_KEY, position);
  };

  // A pause in typing starts the search.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const load = useCallback(
    async (quiet = false): Promise<InboxPage | null> => {
      const request = ++listRequest.current;
      if (!quiet) setLoading(true);
      try {
        const next = await workflowInboxService.list({
          folder,
          filter: filter || undefined,
          sort,
          type: type || undefined,
          search: search || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (request !== listRequest.current) return null;
        setData(next);
        setPage(next.page);
        setError('');
        const shown = new Set(next.items.map((i) => i.key));
        setChecked((old) => new Set([...old].filter((k) => shown.has(k))));
        return next;
      } catch (e) {
        // A background refresh that fails leaves the list as it is.
        if (request === listRequest.current && !quiet) setError(messageOf(e, 'The inbox could not be loaded.'));
        return null;
      } finally {
        if (request === listRequest.current) setLoading(false);
      }
    },
    [folder, filter, sort, type, search, page],
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const patch = useCallback((keys: string[], change: Partial<InboxItem>) => {
    const has = new Set(keys);
    setData((old) => old && { ...old, items: old.items.map((i) => (has.has(i.key) ? { ...i, ...change } : i)) });
    setDetail((old) => (old && has.has(old.key) ? { ...old, ...change } : old));
  }, []);

  const readDetail = useCallback(async (key: string) => {
    const request = ++detailRequest.current;
    setDetailError('');
    try {
      const next = await workflowInboxService.detail(key);
      if (request === detailRequest.current) setDetail(next);
    } catch (e) {
      if (request === detailRequest.current) setDetailError(messageOf(e, 'This request could not be opened.'));
    }
  }, []);

  const closePane = () => {
    detailRequest.current += 1;
    setOpenKey(null);
    setDetail(null);
    setDetailError('');
  };

  const mark = useCallback(
    async (keys: string[], marks: { read?: boolean; flagged?: boolean; snoozedUntil?: string | null }) => {
      try {
        await workflowInboxService.mark(keys, marks);
      } catch (e) {
        toast({ title: 'The mark was not saved', description: messageOf(e, 'Try again.'), variant: 'destructive' });
      }
      await load(true);
    },
    [load],
  );

  const open = useCallback(
    (item: InboxItem) => {
      if (pane === 'off' && window.innerWidth >= 1024) {
        if (item.unread) void workflowInboxService.mark([item.key], { read: true }).catch(() => undefined);
        router.push(`/workflow/approvals/${item.key}`);
        return;
      }
      setOpenKey(item.key);
      setDetail((old) => (old?.key === item.key ? old : null));
      void readDetail(item.key);
      if (item.unread) {
        patch([item.key], { unread: false });
        void mark([item.key], { read: true });
      }
    },
    [pane, router, readDetail, patch, mark],
  );

  const changeFolder = (next: InboxFolder) => {
    setFolder(next);
    setFilter('');
    setType('');
    setPage(1);
    setChecked(new Set());
    setFailures([]);
    closePane();
    listBox.current?.scrollTo({ top: 0 });
  };

  const check = (key: string, range: boolean) => {
    const keys = items.map((i) => i.key);
    const from = keys.indexOf(lastChecked.current ?? '');
    const to = keys.indexOf(key);
    const on = !checked.has(key);
    const touched = range && from >= 0 ? keys.slice(Math.min(from, to), Math.max(from, to) + 1) : [key];
    const next = new Set(checked);
    for (const k of touched) {
      if (on) next.add(k);
      else next.delete(k);
    }
    lastChecked.current = key;
    setChecked(next);
  };

  // The buttons act on the ticked lines, or on the open one when none is ticked.
  const openItem = items.find((i) => i.key === openKey) ?? detail;
  const targets: InboxItem[] = checked.size ? items.filter((i) => checked.has(i.key)) : openItem ? [openItem] : [];
  const decidable = targets.filter((t) => t.canDecide);
  const delegable = checked.size
    ? decidable.filter((t) => t.source === 'approval')
    : detail && detail.key === openKey && detail.canDelegate
      ? [detail]
      : decidable.filter((t) => t.source === 'approval');
  const anyUnread = targets.some((t) => t.unread);
  const allFlagged = targets.length > 0 && targets.every((t) => t.flagged);
  const allChecked = items.length > 0 && items.every((i) => checked.has(i.key));

  // On a phone the open request has its own decision buttons, and a list without ticks needs none.
  const decideClass = checked.size ? '' : 'max-lg:hidden';
  const sortClass = targets.length ? '' : 'max-lg:hidden';

  const ask = (action: InboxAction, on: InboxItem[]) => {
    if (on.length) setDialog({ action, items: on });
  };

  const decide = async (comment: string, toUserId?: string) => {
    if (!dialog) return;
    const { action, items: on } = dialog;
    const position = items.findIndex((i) => i.key === openKey);
    const result = await workflowInboxService.act(on.map((i) => i.key), action, comment || undefined, toUserId);
    const subjectOf = new Map(on.map((i) => [i.key, i.subject]));
    // One request on its own: say what went wrong where the user is looking.
    if (on.length === 1 && result.failed.length) throw new Error(result.failed[0].message);
    setDialog(null);
    setChecked(new Set());
    setFailures(result.failed.map((f) => `${subjectOf.get(f.key) ?? 'Request'}: ${f.message}`));
    if (result.done.length) {
      toast({
        title: result.done.length === 1 ? `Request ${DONE_WORDS[action]}` : `${result.done.length} requests ${DONE_WORDS[action]}`,
        variant: 'success',
      });
    }
    const next = await load(true);
    if (!openKey || !result.done.includes(openKey)) return;
    // Like a mail program: the next line opens once this one has left the folder.
    const follow = next?.items.some((i) => i.key === openKey)
      ? next.items.find((i) => i.key === openKey)
      : next?.items[Math.min(Math.max(position, 0), next.items.length - 1)];
    if (follow && window.innerWidth >= 1024) open(follow);
    else closePane();
  };

  const toggleFlag = async (on: InboxItem[]) => {
    const flagged = !on.every((i) => i.flagged);
    patch(on.map((i) => i.key), { flagged });
    await mark(on.map((i) => i.key), { flagged });
  };

  const toggleRead = async (on: InboxItem[]) => {
    const read = on.some((i) => i.unread);
    patch(on.map((i) => i.key), { unread: !read });
    await mark(on.map((i) => i.key), { read });
  };

  const snooze = async (on: InboxItem[], choice: SnoozeChoice | null) => {
    const until = choice ? snoozeUntil(choice) : null;
    const keys = on.map((i) => i.key);
    if (openKey && keys.includes(openKey)) closePane();
    setChecked(new Set());
    // It comes back as new, so it is not overlooked.
    await mark(keys, { snoozedUntil: until?.toISOString() ?? null, read: false });
    toast({ title: until ? `Back in your inbox on ${dateTimeText(until)}` : 'Back in your inbox', variant: 'success' });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (dialog || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const at = items.findIndex((i) => i.key === openKey);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && pane !== 'off' && items.length) {
      const to = e.key === 'ArrowDown' ? Math.min(at + 1, items.length - 1) : Math.max(at - 1, 0);
      e.preventDefault();
      if (to === at) return;
      open(items[to]);
      listBox.current?.querySelector(`[data-key="${items[to].key}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'a') ask('approve', decidable);
    else if (e.key === 'r') ask('reject', decidable);
    else if (e.key === 'f' && targets.length) void toggleFlag(targets);
    else if (e.key === 'u' && decidable.length) void toggleRead(decidable);
    else if (e.key === 'Escape' && checked.size) setChecked(new Set());
    else return;
    e.preventDefault();
  };

  const shown = FOLDERS.filter((f) => (f.id !== 'all' && f.id !== 'queue') || (counts && counts[f.id] !== null) || f.id === folder);
  const current = FOLDERS.find((f) => f.id === folder)!;
  const filtered = !!(filter || type || search);
  const from = data && data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const canSnooze = decidable.filter((t) => t.source === 'approval');

  return (
    <div className="flex h-[calc(100dvh-4.75rem)] min-h-[24rem] flex-col px-3 pb-3" onKeyDown={onKey}>
      <div className="flex flex-wrap items-center gap-2 pb-2">
        <h1 className="text-xl font-semibold text-gray-900">Workflow inbox</h1>
        <div className="relative w-full sm:ml-auto sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            aria-label="Search requests"
            placeholder={`Search ${current.name.toLowerCase()}`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="h-8 w-full rounded border border-gray-300 pl-8 pr-2 text-sm"
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div role="toolbar" aria-label="Actions" className="flex items-center gap-1 overflow-x-auto border-b border-gray-200 px-2 py-1">
          <Button size="sm" className={decideClass} disabled={!decidable.length} onClick={() => ask('approve', decidable)} title="Approve (A)">
            <Check /> Approve{checked.size > 0 && decidable.length > 0 ? ` (${decidable.length})` : ''}
          </Button>
          <Button size="sm" className={decideClass} variant="ghost" disabled={!decidable.length} onClick={() => ask('reject', decidable)} title="Reject (R)">
            <X /> Reject
          </Button>
          <Button size="sm" className={decideClass} variant="ghost" disabled={!decidable.length} onClick={() => ask('send-back', decidable)}>
            <CornerUpLeft /> Send back
          </Button>
          <Button size="sm" className={decideClass} variant="ghost" disabled={!delegable.length} onClick={() => ask('delegate', delegable)}>
            <Forward /> Delegate
          </Button>
          <span aria-hidden className="mx-1 hidden h-5 w-px shrink-0 bg-gray-200 lg:block" />
          <Button size="sm" className={sortClass} variant="ghost" disabled={!targets.length} onClick={() => toggleFlag(targets)} title="Flag (F)">
            <Flag /> {allFlagged ? 'Remove flag' : 'Flag'}
          </Button>
          <Button size="sm" className={sortClass} variant="ghost" disabled={!decidable.length} onClick={() => toggleRead(decidable)} title="Read or unread (U)">
            {anyUnread ? <MailOpen /> : <Mail />} {anyUnread ? 'Mark read' : 'Mark unread'}
          </Button>
          {folder === 'snoozed' ? (
            <Button size="sm" className={sortClass} variant="ghost" disabled={!canSnooze.length} onClick={() => snooze(canSnooze, null)}>
              <Inbox /> Back to inbox
            </Button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className={sortClass} variant="ghost" disabled={!canSnooze.length}>
                  <AlarmClock /> Snooze
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={() => snooze(canSnooze, 'later')}>For 3 hours</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => snooze(canSnooze, 'tomorrow')}>Until tomorrow, 09:00</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => snooze(canSnooze, 'week')}>Until Monday, 09:00</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => load()} title="Refresh" aria-label="Refresh">
              <RefreshCw className={loading ? 'animate-spin' : ''} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className="hidden lg:inline-flex">
                  <PanelRight /> Preview
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Preview pane</DropdownMenuLabel>
                {PANES.map((p) => (
                  <DropdownMenuItem key={p.id} onSelect={() => choosePane(p.id)}>
                    <p.icon className="mr-2 h-4 w-4" /> {p.name}
                    {pane === p.id && <Check className="ml-auto h-4 w-4" aria-label="Chosen" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </div>

        {failures.length > 0 && (
          <div role="alert" className="flex items-start gap-2 border-b border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="max-h-24 min-w-0 flex-1 overflow-y-auto">
              {failures.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <button type="button" aria-label="Dismiss" onClick={() => setFailures([])}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1">
          <nav aria-label="Folders" className="hidden w-44 shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50 p-1.5 md:block">
            {shown.map((f) => {
              const n = counts?.[f.id];
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-current={f.id === folder}
                  onClick={() => changeFolder(f.id)}
                  className={`flex h-8 w-full items-center gap-2 rounded px-2 text-left text-sm ${
                    f.id === folder ? 'bg-primary-100 font-semibold text-primary-900' : 'text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <f.icon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  {!!n && <span className="text-xs text-gray-600">{n}</span>}
                </button>
              );
            })}
          </nav>

          <div className={`flex min-h-0 min-w-0 flex-1 ${pane === 'bottom' ? 'lg:flex-col' : ''}`}>
            <section
              aria-label={current.name}
              className={`min-h-0 min-w-0 flex-col ${openKey ? 'hidden lg:flex' : 'flex'} ${
                pane === 'right' ? 'flex-1 lg:w-[23rem] lg:flex-none lg:border-r lg:border-gray-200' : pane === 'bottom' ? 'flex-1 lg:h-[45%] lg:flex-none lg:border-b lg:border-gray-200' : 'flex-1'
              }`}
            >
              <div className="space-y-1.5 border-b border-gray-200 px-2 py-1.5">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    title="Select all on this page"
                    checked={allChecked}
                    ref={(box) => {
                      if (box) box.indeterminate = checked.size > 0 && !allChecked;
                    }}
                    onChange={() => setChecked(allChecked ? new Set() : new Set(items.map((i) => i.key)))}
                    className="ml-[3px] h-4 w-4 accent-primary-600"
                  />
                  <select
                    aria-label="Folder"
                    value={folder}
                    onChange={(e) => changeFolder(e.target.value as InboxFolder)}
                    className="h-7 min-w-0 rounded border border-gray-300 px-1 text-sm md:hidden"
                  >
                    {shown.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <span className="hidden min-w-0 truncate text-sm font-semibold text-gray-900 md:block">
                    {checked.size ? `${checked.size} selected` : current.name}
                  </span>
                  <select
                    aria-label="Type"
                    value={type}
                    onChange={(e) => {
                      setType(e.target.value);
                      setPage(1);
                    }}
                    className="ml-auto h-7 min-w-0 max-w-[8.5rem] rounded border border-gray-300 px-1 text-xs"
                  >
                    <option value="">All types</option>
                    {data?.types.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Sort"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as InboxSort);
                      setPage(1);
                    }}
                    className="h-7 rounded border border-gray-300 px-1 text-xs"
                  >
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="due">Due first</option>
                    <option value="priority">Priority</option>
                  </select>
                </div>
                <div role="group" aria-label="Filter" className="flex gap-1 overflow-x-auto">
                  {FILTERS.map((f) => {
                    const n = f.count && folder === 'inbox' ? counts?.[f.count] : 0;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={filter === f.id}
                        onClick={() => {
                          setFilter(f.id);
                          setPage(1);
                        }}
                        className={`h-6 shrink-0 rounded px-2 text-xs ${
                          filter === f.id ? 'bg-primary-600 text-white' : 'text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {f.name}
                        {!!n && ` ${n}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div ref={listBox} className="min-h-0 flex-1 overflow-y-auto">
                {error ? (
                  <div role="alert" className="p-3 text-sm text-red-800">
                    <p>{error}</p>
                    <Button size="sm" variant="outline" className="mt-2" onClick={() => load()}>
                      Try again
                    </Button>
                  </div>
                ) : !data ? (
                  <p className="p-3 text-sm text-gray-600">Loading…</p>
                ) : items.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 px-3 py-10 text-center text-sm text-gray-600">
                    <CheckCheck className="h-6 w-6 text-gray-400" />
                    {filtered ? 'No request matches.' : current.empty}
                    {filtered && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setFilter('');
                          setType('');
                          setTyped('');
                        }}
                      >
                        Show all
                      </Button>
                    )}
                  </div>
                ) : (
                  <MessageList
                    items={items}
                    sort={sort}
                    openKey={openKey}
                    checked={checked}
                    wide={pane !== 'right'}
                    onOpen={open}
                    onCheck={check}
                    onFlag={(i) => toggleFlag([i])}
                    onAction={(a, i) => ask(a, [i])}
                  />
                )}
              </div>

              {data && data.total > 0 && (
                <div className="flex items-center gap-1 border-t border-gray-200 px-3 py-1 text-xs text-gray-600">
                  <span>
                    {from} to {to} of {data.total}
                  </span>
                  {pages > 1 && (
                    <span className="ml-auto flex">
                      <Button size="sm" variant="ghost" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        <ChevronLeft />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                        <ChevronRight />
                      </Button>
                    </span>
                  )}
                </div>
              )}
            </section>

            {(pane !== 'off' || openKey) && (
              <section
                aria-label="Preview"
                className={`min-h-0 min-w-0 flex-1 overflow-y-auto ${openKey ? '' : 'hidden lg:block'} ${pane === 'off' ? 'lg:hidden' : ''}`}
              >
                {openKey && (
                  <Button variant="ghost" size="sm" className="m-1 lg:hidden" onClick={closePane}>
                    <ArrowLeft /> Back to {current.name.toLowerCase()}
                  </Button>
                )}
                {detailError ? (
                  <div role="alert" className="p-3 text-sm text-red-800">
                    <p>{detailError}</p>
                    <Button size="sm" variant="outline" className="mt-2" onClick={() => openKey && readDetail(openKey)}>
                      Try again
                    </Button>
                  </div>
                ) : detail && detail.key === openKey ? (
                  <ReadingPane
                    key={detail.key}
                    item={detail}
                    onAction={(a) => ask(a, [detail])}
                    onFlag={() => toggleFlag([detail])}
                    onChanged={async () => {
                      await Promise.all([readDetail(detail.key), load(true)]);
                    }}
                  />
                ) : openKey ? (
                  <p className="p-3 text-sm text-gray-600">Loading…</p>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-gray-600">
                    <Mail className="h-8 w-8 text-gray-300" />
                    Choose a request to read it here.
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>

      {dialog && <DecisionDialog action={dialog.action} items={dialog.items} onClose={() => setDialog(null)} onSubmit={decide} />}
    </div>
  );
}
