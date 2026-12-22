'use client';

import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { List, Users, Mail, Phone, Filter as FilterIcon, TrendingUp, Target, Calendar, Search, Plus, Edit, Trash2, Eye, Download, Upload, CheckCircle, XCircle, Clock, BarChart3, Send, UserPlus, Copy, Archive } from 'lucide-react';
import { crmService } from '@/services/crm.service';
import { exportToCsv } from '@/lib/export';
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog';
import { Shell } from '@/components/sales/DialogShell';
import { useAuth } from '@/context/AuthContext';
import type { ContactListMemberView } from '@/services/crm.service';

interface ContactList {
  id: string;
  name: string;
  description: string;
  contactCount: number;
  type: 'static' | 'dynamic' | 'smart';
  category: string;
  filters: string[];
  emailsSent: number;
  openRate: number;
  clickRate: number;
  unsubscribeRate: number;
  lastUpdated: string;
  createdDate: string;
  owner: string;
  status: 'active' | 'archived' | 'draft';
  color: string;
  tags: string[];
}


/** One criterion's value: a plain value, one of several, or bounds such as { gte: 12 }. */
const criterionText = (v: unknown): string =>
  Array.isArray(v)
    ? v.join(', ')
    : v && typeof v === 'object'
      ? Object.entries(v).map(([op, x]) => `${{ gte: 'at least', lte: 'at most', gt: 'over', lt: 'under' }[op] ?? op} ${x}`).join(', ')
      : String(v);

const toList = (r: any): ContactList => ({
  id: String(r.id ?? ''),
  name: r.name ?? '',
  description: r.description ?? '',
  contactCount: r.contactCount ?? 0,
  type: (r.type ?? 'static') as ContactList['type'],
  category: r.category ?? '',
  filters: Array.isArray(r.filters)
    ? r.filters
    : Array.isArray(r.criteria)
      ? r.criteria
      : r.criteria
        ? Object.entries(r.criteria).map(([k, v]) => `${k}: ${criterionText(v)}`)
        : [],
  emailsSent: r.emailsSent ?? 0,
  openRate: r.openRate ?? 0,
  clickRate: r.clickRate ?? 0,
  unsubscribeRate: r.unsubscribeRate ?? 0,
  lastUpdated: r.lastUpdated ?? r.lastUsed ?? r.updatedAt ?? '',
  createdDate: r.createdDate ?? r.createdAt ?? '',
  owner: r.owner ?? '',
  status: (r.status ?? 'active') as ContactList['status'],
  color: r.color ?? '',
  tags: Array.isArray(r.tags) ? r.tags : [],
});

/** criteria object <-> "field = value" lines (comma list = one of). */
const criteriaToText = (c: any): string => {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return '';
  if (Array.isArray(c.conditions)) {
    return (c.conditions ?? []).map((x: any) => `${x.field} ${x.operator} ${x.value ?? ''}`.trim()).join('\n');
  }
  return Object.entries(c)
    .map(([k, v]) => `${k} = ${criterionText(v)}`)
    .join('\n');
};

const textToCriteria = (text: string): Record<string, any> | null => {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return null;
  const out: Record<string, any> = {};
  for (const line of lines) {
    const m = line.match(/^([\w.]+)\s*=\s*(.+)$/);
    if (!m) throw new Error(`Criteria line "${line}" should look like: field = value`);
    const values = m[2].split(',').map((v) => v.trim()).filter(Boolean);
    out[m[1]] = values.length > 1 ? values : values[0];
  }
  return out;
};

const LIST_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'type', label: 'Type', type: 'select', required: true, options: [
    { value: 'static', label: 'Static (pick contacts)' },
    { value: 'dynamic', label: 'Dynamic (contacts matching criteria)' },
  ] },
  { key: 'description', label: 'Description', type: 'textarea', wide: true },
  { key: 'status', label: 'Status', type: 'select', required: true, options: ['active', 'draft', 'archived'] },
  { key: 'owner', label: 'Owner' },
  { key: 'tags', label: 'Tags (comma separated)', type: 'tags', wide: true },
  {
    key: 'criteriaText',
    label: 'Criteria for dynamic lists, one per line: field = value (e.g. status = vip, city = Pune, Mumbai)',
    type: 'textarea',
    wide: true,
  },
  { key: 'isShared', label: 'Shared with the team', type: 'checkbox' },
];

export default function ContactListsPage() {
  const [lists, setLists] = useState<ContactList[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<ContactListMemberView[]>([]);
  const [rawById, setRawById] = useState<Record<string, any>>({});
  const [listDialog, setListDialog] = useState<{ id: string; mode: 'view' | 'edit' } | null>(null);
  const [adding, setAdding] = useState<ContactList | null>(null);
  const [sending, setSending] = useState<ContactList | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { user } = useAuth();

  const replaceList = (raw: any) => {
    setLists((prev) => (prev.some((l) => l.id === String(raw.id)) ? prev.map((l) => (l.id === String(raw.id) ? toList(raw) : l)) : [toList(raw), ...prev]));
    setRawById((prev) => ({ ...prev, [String(raw.id)]: raw }));
  };

  const duplicateList = async (id: string) => {
    try {
      replaceList(await crmService.contactLists.duplicate(id));
      setNotice('List copied.');
    } catch (e: any) {
      setError(e?.message || 'Failed to copy list');
    }
  };

  const exportList = async (list: ContactList) => {
    try {
      const rows = await crmService.contactLists.members(list.id);
      if (!rows.length) {
        setNotice(`"${list.name}" has no contacts to export.`);
        return;
      }
      exportToCsv(`${(list.name ?? '').replace(/[^a-z0-9-_]+/gi, '-')}-contacts`, rows, [
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        { key: 'phone', label: 'Phone' },
        { key: 'company', label: 'Company' },
        { key: 'title', label: 'Title' },
        { key: 'status', label: 'Status' },
        { key: 'addedDate', label: 'Added' },
      ]);
    } catch (e: any) {
      setError(e?.message || 'Failed to export list');
    }
  };

  const memberAction = async (contactId: string, action: 'remove' | 'subscribed' | 'unsubscribed') => {
    if (!selectedList) return;
    try {
      if (action === 'remove') {
        if (!window.confirm('Remove this contact from the list?')) return;
        replaceList(await crmService.contactLists.removeMember(selectedList.id, contactId));
        setContacts((prev) => prev.filter((c) => c.id !== contactId));
      } else {
        setContacts(await crmService.contactLists.setMemberStatus(selectedList.id, contactId, action));
      }
    } catch (e: any) {
      setContactsError(e?.message || 'Update failed');
    }
  };
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true); setError(null);
        const data = await crmService.contactLists.getAll();
        const rows = Array.isArray(data) ? data : [];
        if (!mounted) return;
        setLists(rows.map(toList));
        setRawById(Object.fromEntries(rows.map((r: any) => [String(r.id), r])));
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message || 'Failed to load'); setLists([]);
      } finally { if (mounted) setLoading(false); }
    })();
    return () => { mounted = false; };
  }, []);
  const handleDeleteList = async (id: string) => {
    if (!id) return;
    if (typeof window !== 'undefined' && !window.confirm('Delete this contact list?')) return;
    try {
      await crmService.contactLists.delete(id);
      setLists(prev => prev.filter(l => l.id !== id));
    } catch (e: any) {
      setError(e?.message || 'Failed to delete list');
    }
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'static' | 'dynamic' | 'smart'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'archived' | 'draft'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'contacts' | 'openRate' | 'updated'>('updated');
  const [selectedList, setSelectedList] = useState<ContactList | null>(null);

  useEffect(() => {
    if (!selectedList) {
      setContacts([]);
      setContactsError(null);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        setContactsLoading(true);
        setContactsError(null);
        const rows = await crmService.contactLists.members(selectedList.id);
        if (!mounted) return;
        setContacts(rows);
      } catch (e: any) {
        if (!mounted) return;
        setContactsError(e?.message || 'Failed to load contacts');
        setContacts([]);
      } finally {
        if (mounted) setContactsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [selectedList]);

  const categories = ['all', ...Array.from(new Set(lists.map(l => l.category)))];

  const filteredLists = lists
    .filter(list => {
      const matchesSearch = (list.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (list.description ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (list.tags ?? []).some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesType = filterType === 'all' || list.type === filterType;
      const matchesCategory = filterCategory === 'all' || list.category === filterCategory;
      const matchesStatus = filterStatus === 'all' || list.status === filterStatus;
      return matchesSearch && matchesType && matchesCategory && matchesStatus;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return (a.name ?? '').localeCompare(b.name ?? '');
        case 'contacts':
          return b.contactCount - a.contactCount;
        case 'openRate':
          return b.openRate - a.openRate;
        case 'updated':
          return new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime();
        default:
          return 0;
      }
    });

  const sentLists = lists.filter(l => l.emailsSent > 0);
  const stats = {
    totalLists: lists.filter(l => l.status === 'active').length,
    totalContacts: lists.reduce((sum, l) => sum + (Number(l.contactCount) || 0), 0),
    avgOpenRate: sentLists.length ? sentLists.reduce((sum, l) => sum + (Number(l.openRate) || 0), 0) / (sentLists.length || 1) : 0,
    avgClickRate: sentLists.length ? sentLists.reduce((sum, l) => sum + (Number(l.clickRate) || 0), 0) / (sentLists.length || 1) : 0,
    totalEmailsSent: lists.reduce((sum, l) => sum + (Number(l.emailsSent) || 0), 0),
    avgUnsubscribeRate: sentLists.length ? sentLists.reduce((sum, l) => sum + (Number(l.unsubscribeRate) || 0), 0) / (sentLists.length || 1) : 0,
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'static':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'dynamic':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'smart':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'archived':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'draft':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getEngagementColor = (score: number) => {
    if (score >= 75) return 'text-green-600';
    if (score >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getPerformanceColor = (rate: number, type: 'open' | 'click' | 'unsub') => {
    if (type === 'unsub') {
      if (rate < 1) return 'text-green-600';
      if (rate < 2) return 'text-yellow-600';
      return 'text-red-600';
    }
    if (rate >= 40) return 'text-green-600';
    if (rate >= 25) return 'text-yellow-600';
    return 'text-orange-600';
  };

  return (
    <div className="w-full h-full px-3 py-2 ">
      {error && (<div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>)}
      {notice && (
        <div className="mb-3 flex justify-between rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-green-700">Dismiss</button>
        </div>
      )}
      <div className="mb-8">
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 mb-8">
          <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <List className="w-8 h-8 opacity-80" />
            </div>
            <div className="text-3xl font-bold mb-1">{stats.totalLists}</div>
            <div className="text-purple-100">Active Lists</div>
          </div>

          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <Users className="w-8 h-8 opacity-80" />
            </div>
            <div className="text-3xl font-bold mb-1">{((Number(stats.totalContacts) || 0) / 1000).toFixed(1)}K</div>
            <div className="text-blue-100">Total Contacts</div>
          </div>

          <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <Mail className="w-8 h-8 opacity-80" />
            </div>
            <div className="text-3xl font-bold mb-1">{((Number(stats.totalEmailsSent) || 0) / 1000).toFixed(0)}K</div>
            <div className="text-green-100">Emails Sent</div>
          </div>

          <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <Target className="w-8 h-8 opacity-80" />
            </div>
            <div className="text-3xl font-bold mb-1">{Number(stats.avgOpenRate ?? 0).toFixed(1)}%</div>
            <div className="text-orange-100">Avg Open Rate</div>
          </div>

          <div className="bg-gradient-to-br from-teal-500 to-teal-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <TrendingUp className="w-8 h-8 opacity-80" />
            </div>
            <div className="text-3xl font-bold mb-1">{Number(stats.avgClickRate ?? 0).toFixed(1)}%</div>
            <div className="text-teal-100">Avg Click Rate</div>
          </div>

          <div className="bg-gradient-to-br from-red-500 to-red-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <XCircle className="w-8 h-8 opacity-80" />
            </div>
            <div className="text-3xl font-bold mb-1">{Number(stats.avgUnsubscribeRate ?? 0).toFixed(1)}%</div>
            <div className="text-red-100">Avg Unsub Rate</div>
          </div>
        </div>

        {/* Filters and Search */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="flex flex-wrap gap-2">
            <div className="flex-1 min-w-[300px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  placeholder="Search lists, tags..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Types</option>
                <option value="static">Static</option>
                <option value="dynamic">Dynamic</option>
                <option value="smart">Smart</option>
              </select>

              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as any)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
                <option value="draft">Draft</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="updated">Sort by Updated</option>
                <option value="name">Sort by Name</option>
                <option value="contacts">Sort by Contacts</option>
                <option value="openRate">Sort by Open Rate</option>
              </select>

              <button
                type="button"
                disabled={filteredLists.length === 0}
                onClick={() =>
                  exportToCsv(
                    `contact-lists-${new Date().toISOString().slice(0, 10)}`,
                    filteredLists.map((l) => ({ ...l, tags: (l.tags ?? []).join('; '), filters: (l.filters ?? []).join('; ') })),
                    [
                      { key: 'name', label: 'List' },
                      { key: 'type', label: 'Type' },
                      { key: 'status', label: 'Status' },
                      { key: 'category', label: 'Category' },
                      { key: 'contactCount', label: 'Contacts' },
                      { key: 'filters', label: 'Filters' },
                      { key: 'tags', label: 'Tags' },
                      { key: 'owner', label: 'Owner' },
                      { key: 'lastUpdated', label: 'Last updated' },
                    ],
                  )
                }
                className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Lists Grid */}
      <div className="grid grid-cols-1 gap-3">
        {loading && (
          <div className="py-8 text-center text-gray-500 text-sm">Loading contact lists…</div>
        )}
        {!loading && !error && filteredLists.length === 0 && (
          <div className="py-8 text-center text-gray-500 text-sm">No contact lists found.</div>
        )}
        {filteredLists.map((list) => (
          <div key={list.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow">
            <div className="p-6">
              <div className="flex justify-between items-start mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-xl font-semibold text-gray-900">{list.name}</h3>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getTypeColor(list.type)}`}>
                      {list.type}
                    </span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(list.status)}`}>
                      {list.status}
                    </span>
                    <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs">
                      {list.category}
                    </span>
                  </div>
                  <p className="text-gray-600 text-sm mb-3">{list.description}</p>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-2 mb-2">
                    {(list.tags ?? []).map((tag, index) => (
                      <span key={index} className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs">
                        #{tag}
                      </span>
                    ))}
                  </div>

                  {/* Filters */}
                  <div className="mb-2">
                    <div className="text-xs text-gray-600 mb-2">Applied Filters:</div>
                    <div className="flex flex-wrap gap-2">
                      {(list.filters ?? []).map((filter, index) => (
                        <span key={index} className="px-2 py-1 bg-gray-100 text-gray-700 rounded-full text-xs">
                          {filter}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 ml-4">
                  <button
                    type="button"
                    onClick={() => setListDialog({ id: list.id, mode: 'view' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                  >
                    <Eye className="w-4 h-4 text-gray-600" />
                    <span className="text-gray-700">View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setListDialog({ id: list.id, mode: 'edit' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                  >
                    <Edit className="w-4 h-4 text-gray-600" />
                    <span className="text-gray-700">Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateList(list.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                  >
                    <Copy className="w-4 h-4 text-gray-600" />
                    <span className="text-gray-700">Copy</span>
                  </button>
                  <button
                    onClick={() => handleDeleteList(list.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 rounded-lg hover:bg-red-50 text-sm"
                  >
                    <Trash2 className="w-4 h-4 text-red-600" />
                    <span className="text-red-600">Delete</span>
                  </button>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-6 gap-2 mb-2 pt-4 border-t border-gray-100">
                <div className="bg-blue-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-blue-600 text-sm mb-1">
                    <Users className="w-4 h-4" />
                    Contacts
                  </div>
                  <div className="text-2xl font-bold text-blue-900">
                    {(list.contactCount ?? 0).toLocaleString()}
                  </div>
                </div>

                <div className="bg-green-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-green-600 text-sm mb-1">
                    <Mail className="w-4 h-4" />
                    Emails Sent
                  </div>
                  <div className="text-2xl font-bold text-green-900">
                    {(list.emailsSent ?? 0).toLocaleString()}
                  </div>
                </div>

                <div className="bg-orange-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-orange-600 text-sm mb-1">
                    <Target className="w-4 h-4" />
                    Open Rate
                  </div>
                  <div className={`text-2xl font-bold ${getPerformanceColor(list.openRate, 'open')}`}>
                    {Number(list.openRate ?? 0).toFixed(1)}%
                  </div>
                </div>

                <div className="bg-teal-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-teal-600 text-sm mb-1">
                    <TrendingUp className="w-4 h-4" />
                    Click Rate
                  </div>
                  <div className={`text-2xl font-bold ${getPerformanceColor(list.clickRate, 'click')}`}>
                    {Number(list.clickRate ?? 0).toFixed(1)}%
                  </div>
                </div>

                <div className="bg-red-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-red-600 text-sm mb-1">
                    <XCircle className="w-4 h-4" />
                    Unsub Rate
                  </div>
                  <div className={`text-2xl font-bold ${getPerformanceColor(list.unsubscribeRate, 'unsub')}`}>
                    {Number(list.unsubscribeRate ?? 0).toFixed(1)}%
                  </div>
                </div>

                <div className="bg-purple-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-purple-600 text-sm mb-1">
                    <Calendar className="w-4 h-4" />
                    Updated
                  </div>
                  <div className="text-sm font-bold text-purple-900">
                    {dateText(list.lastUpdated, 'en-US', { month: 'short', day: 'numeric' })}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-4 border-t border-gray-100">
                <button
                  onClick={() => setSelectedList(list)}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                  <Eye className="w-4 h-4" />
                  View Contacts
                </button>
                <button
                  type="button"
                  onClick={() => setSending(list)}
                  disabled={list.status === 'archived'}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Send Campaign
                </button>
                <button
                  type="button"
                  onClick={() => setAdding(list)}
                  disabled={list.type !== 'static' && !!rawById[list.id]?.criteria && !Array.isArray(rawById[list.id]?.criteria)}
                  title={list.type !== 'static' ? 'Dynamic lists take their contacts from the criteria' : undefined}
                  className="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                >
                  <UserPlus className="w-4 h-4" />
                  Add Contacts
                </button>
                <button
                  type="button"
                  onClick={() => exportList(list)}
                  className="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  <Download className="w-4 h-4" />
                  Export
                </button>
              </div>

              {/* Metadata */}
              <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center text-xs text-gray-500">
                <span>Owner: {list.owner}</span>
                <span>Created: {dateText(list.createdDate)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* List Contacts Modal */}
      {selectedList && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg  w-full max-h-[80vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200 sticky top-0 bg-white">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 mb-2">{selectedList.name}</h2>
                  <p className="text-gray-600">{(selectedList.contactCount ?? 0).toLocaleString()} contacts in this list</p>
                </div>
                <button
                  onClick={() => setSelectedList(null)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="space-y-2">
                {contactsLoading && (
                  <div className="text-center py-8 text-gray-500">Loading contacts…</div>
                )}
                {contactsError && !contactsLoading && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {contactsError}
                  </div>
                )}
                {!contactsLoading && !contactsError && contacts.map((contact) => (
                  <div key={contact.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-lg font-semibold text-gray-900">{contact.name}</h3>
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            contact.status === 'subscribed' ? 'bg-green-100 text-green-700' :
                            contact.status === 'unsubscribed' ? 'bg-red-100 text-red-700' :
                            'bg-yellow-100 text-yellow-700'
                          }`}>
                            {contact.status}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-sm text-gray-600">
                          <div className="flex items-center gap-2">
                            <Mail className="w-4 h-4" />
                            {contact.email || '—'}
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4" />
                            {contact.phone || '—'}
                          </div>
                          <div>
                            <span className="font-medium">{contact.company || '—'}</span>
                            {contact.title ? ` • ${contact.title}` : ''}
                          </div>
                          <div>
                            Last contact: {contact.lastEngagement ? dateText(contact.lastEngagement) : 'never'}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 ml-3">
                        {contact.status === 'subscribed' ? (
                          <button type="button" onClick={() => memberAction(contact.id, 'unsubscribed')} className="text-xs px-2 py-1 border border-gray-300 rounded hover:bg-white">
                            Unsubscribe
                          </button>
                        ) : (
                          <button type="button" onClick={() => memberAction(contact.id, 'subscribed')} className="text-xs px-2 py-1 border border-gray-300 rounded hover:bg-white">
                            Resubscribe
                          </button>
                        )}
                        {selectedList.type === 'static' && (
                          <button type="button" onClick={() => memberAction(contact.id, 'remove')} className="text-xs px-2 py-1 border border-red-300 text-red-600 rounded hover:bg-red-50">
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {!contactsLoading && !contactsError && contacts.length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    No contacts to display
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {listDialog && rawById[listDialog.id] && (
        <RecordFormDialog
          title={rawById[listDialog.id].name}
          subtitle={`${rawById[listDialog.id].contactCount ?? 0} contacts`}
          fields={LIST_FIELDS}
          initial={{ ...rawById[listDialog.id], criteriaText: criteriaToText(rawById[listDialog.id].criteria) }}
          mode={listDialog.mode}
          wide
          onClose={() => setListDialog(null)}
          onSave={async (values) => {
            const { criteriaText, ...rest } = values;
            const criteria = textToCriteria(String(criteriaText ?? ''));
            if (rest.type === 'dynamic' && !criteria) throw new Error('A dynamic list needs at least one criteria line');
            const saved = await crmService.contactLists.update(listDialog.id, { ...rest, tags: rest.tags ?? [], criteria });
            replaceList(saved);
            setListDialog(null);
          }}
        />
      )}

      {adding && (
        <AddContactsDialog
          list={adding}
          onClose={() => setAdding(null)}
          onAdded={(raw, count) => {
            replaceList(raw);
            setAdding(null);
            setNotice(`${count} contact(s) added to "${raw.name}".`);
          }}
        />
      )}

      {sending && (
        <SendListEmailDialog
          list={sending}
          sender={user?.fullName}
          onClose={() => setSending(null)}
          onSent={(r) => {
            setSending(null);
            setNotice(
              `Sent to ${r.sent} of ${r.audience} contact(s)` +
                (r.failed ? `, ${r.failed} failed` : '') +
                (r.skipped ? `, ${r.skipped} skipped (unsubscribed or no email)` : '') +
                '. Recorded as an email campaign.',
            );
          }}
        />
      )}
    </div>
  );
}

/** Pick CRM contacts to add to a static list. */
function AddContactsDialog({
  list,
  onClose,
  onAdded,
}: {
  list: ContactList;
  onClose: () => void;
  onAdded: (raw: any, count: number) => void;
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [existing, setExisting] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    crmService.contactLists
      .members(list.id)
      .then((m) => setExisting(new Set(m.map((x) => x.id))))
      .catch(() => undefined);
  }, [list.id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const rows = await crmService.contacts.getAll(search.trim() ? { search: search.trim() } : undefined);
        if (active) setResults(Array.isArray(rows) ? rows : []);
      } catch (e: any) {
        if (active) setError(e?.message || 'Failed to load contacts');
      } finally {
        if (active) setLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [search]);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    if (!picked.size) return setError('Pick at least one contact.');
    setBusy(true);
    setError(null);
    try {
      const raw = await crmService.contactLists.addMembers(list.id, Array.from(picked));
      onAdded(raw, picked.size);
    } catch (e: any) {
      setError(e?.message || 'Could not add contacts');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={`Add contacts to ${list.name}`}
      subtitle={`${picked.size} selected`}
      onClose={onClose}
      onSubmit={save}
      submitLabel="Add contacts"
      busy={busy}
      error={error}
      wide
    >
      <input
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
        placeholder="Search contacts by name, email or company"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {loading ? (
        <p className="text-sm text-gray-500">Loading contacts…</p>
      ) : results.length === 0 ? (
        <p className="text-sm text-gray-500">No contacts found.</p>
      ) : (
        <ul className="divide-y border border-gray-200 rounded-lg max-h-80 overflow-y-auto">
          {results.map((c) => {
            const on = existing.has(c.id);
            return (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  aria-label={`Select ${c.firstName} ${c.lastName}`}
                  disabled={on}
                  checked={on || picked.has(c.id)}
                  onChange={() => toggle(c.id)}
                />
                <div className="flex-1">
                  <div className="font-medium text-gray-900">
                    {c.firstName} {c.lastName}
                  </div>
                  <div className="text-xs text-gray-500">
                    {[c.email, c.customerName, c.position].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {on && <span className="text-xs text-gray-500">Already on list</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Shell>
  );
}

/** Email the subscribed contacts on a list. */
function SendListEmailDialog({
  list,
  sender,
  onClose,
  onSent,
}: {
  list: ContactList;
  sender?: string;
  onClose: () => void;
  onSent: (r: { audience: number; sent: number; skipped: number; failed: number }) => void;
}) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState(`Hi {{firstName}},\n\n\n\nRegards,\n${sender ?? ''}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!subject.trim() || !body.trim()) return setError('Subject and message are required.');
    if (!window.confirm(`Send this email to the subscribed contacts on "${list.name}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      onSent(await crmService.contactLists.send(list.id, { subject: subject.trim(), body }));
    } catch (e: any) {
      setError(e?.message || 'Sending failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={`Email ${list.name}`}
      subtitle="Goes to every subscribed contact with an email address. Use {{firstName}}, {{lastName}}, {{company}} as placeholders."
      onClose={onClose}
      onSubmit={send}
      submitLabel="Send"
      busy={busy}
      error={error}
      wide
    >
      <label className="block text-sm">
        <span className="block font-medium text-gray-700 mb-1">Subject</span>
        <input className="w-full px-3 py-2 border border-gray-300 rounded-lg" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="block font-medium text-gray-700 mb-1">Message</span>
        <textarea className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm" rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
    </Shell>
  );
}
