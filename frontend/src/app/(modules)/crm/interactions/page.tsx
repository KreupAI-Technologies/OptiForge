'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Trash2, Phone, Mail, MessageSquare, MapPin, Headphones, AlertCircle, ThumbsUp, Calendar, User, Clock } from 'lucide-react';
import { usePageVisitLogger } from '@/hooks/usePageVisitLogger';
import { useToast, ConfirmDialog } from '@/components/ui';
import { asArray, crmService } from '@/services/crm.service';
import { lookup } from '@/lib/lookup';
import { readable } from '@/lib/readable';

interface Interaction {
  id: string;
  type: 'call' | 'email' | 'meeting' | 'site_visit' | 'support' | 'complaint' | 'feedback';
  customer: string;
  contactPerson: string;
  subject: string;
  performedBy: string;
  dateTime: string;
  duration: string;
  outcome: 'positive' | 'neutral' | 'negative' | 'follow_up_required';
}

const typeIcons = {
  call: Phone,
  email: Mail,
  meeting: MessageSquare,
  site_visit: MapPin,
  support: Headphones,
  complaint: AlertCircle,
  feedback: ThumbsUp,
};

const typeColors = {
  call: 'bg-blue-100 text-blue-700 border-blue-200',
  email: 'bg-purple-100 text-purple-700 border-purple-200',
  meeting: 'bg-green-100 text-green-700 border-green-200',
  site_visit: 'bg-orange-100 text-orange-700 border-orange-200',
  support: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  complaint: 'bg-red-100 text-red-700 border-red-200',
  feedback: 'bg-emerald-100 text-emerald-700 border-emerald-200',
};

const outcomeColors = {
  positive: 'bg-green-100 text-green-700',
  neutral: 'bg-gray-100 text-gray-700',
  negative: 'bg-red-100 text-red-700',
  follow_up_required: 'bg-yellow-100 text-yellow-700',
};

export default function InteractionsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [interactionToDelete, setInteractionToDelete] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<string>('all');

  // Automatically log page visits
  usePageVisitLogger('/crm/interactions', true);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Service returns the raw interaction shape; map defensively to the
        // page's Interaction model.
        const raw = asArray(await crmService.interactions.getAll());
        const mapped: Interaction[] = (raw || []).map((i) => ({
          id: String(i.id),
          type: (i.type ?? 'call') as Interaction['type'],
          customer: i.customer ?? '',
          contactPerson: i.contactPerson ?? '',
          subject: i.subject ?? '',
          performedBy: i.performedBy ?? '',
          dateTime: i.dateTime ?? i.createdAt ?? '',
          duration: i.duration ?? '',
          outcome: (i.outcome ?? 'neutral') as Interaction['outcome'],
        }));
        if (!cancelled) setInteractions(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load interactions');
          setInteractions([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredInteractions = interactions.filter((interaction) => {
    const matchesSearch =
      (interaction.customer ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (interaction.contactPerson ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (interaction.subject ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || interaction.type === typeFilter;
    return matchesSearch && matchesType;
  });

  // Pagination logic

  // Calculate stats
  const today = new Date();
  const oneWeekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);

  const stats = {
    total: interactions.length,
    thisWeek: interactions.filter((i) => new Date(i.dateTime) >= oneWeekAgo).length,
    calls: interactions.filter((i) => i.type === 'call').length,
    meetings: interactions.filter((i) => i.type === 'meeting').length,
  };

  const handleDeleteInteraction = (id: string) => {
    setInteractionToDelete(id);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (interactionToDelete) {
      try {
        await crmService.interactions.delete(interactionToDelete);
      } catch (err) {
        addToast({
          title: 'Not deleted',
          message: err instanceof Error ? err.message : 'The interaction could not be deleted',
          variant: 'error'
        });
        return;
      }
      setInteractions(interactions.filter((i) => i.id !== interactionToDelete));
      addToast({
        title: 'Interaction Deleted',
        message: 'The interaction has been deleted successfully',
        variant: 'success'
      });
      setShowDeleteDialog(false);
      setInteractionToDelete(null);
    }
  };

  const handleViewInteraction = (interaction: Interaction) => {
    router.push(`/crm/interactions/view/${interaction.id}`);
  };

  const formatTypeLabel = (type: string) => {
    return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const formatOutcomeLabel = (outcome: string) => {
    return outcome.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading interactions…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && interactions.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No interactions found.
        </div>
      )}
      {/* Stats with Add Button */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Interactions</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
              </div>
              <MessageSquare className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">This Week</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.thisWeek}</p>
              </div>
              <Calendar className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Calls</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.calls}</p>
              </div>
              <Phone className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Meetings</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.meetings}</p>
              </div>
              <MessageSquare className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/crm/interactions/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Log Interaction</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search interactions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Types</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="site_visit">Site Visit</option>
          <option value="support">Support</option>
          <option value="complaint">Complaint</option>
          <option value="feedback">Feedback</option>
        </select>
        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Time</option>
          <option value="today">Today</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[calc(100vh-400px)] overflow-y-auto">
          <DataGrid search={false} emptyText={null}>
            <thead className="sticky top-0">
            <tr>
              <th>Date/Time</th>
              <th>Type</th>
              <th>Customer</th>
              <th>Contact Person</th>
              <th>Subject</th>
              <th>Performed By</th>
              <th>Duration</th>
              <th>Outcome</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredInteractions.map((interaction) => {
              const TypeIcon = lookup(typeIcons, interaction.type);
              return (
                <tr key={interaction.id}>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Clock className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-900">{readable(interaction.dateTime)}</span>
                    </div>
                  </td>
                  <td>
                    <div className={`inline-flex items-center space-x-1 px-2 py-1 rounded-lg border ${typeColors[interaction.type]}`}>
                      <TypeIcon className="h-4 w-4" />
                      <span className="text-xs font-semibold">{formatTypeLabel(interaction.type)}</span>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{interaction.customer}</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-900">{readable(interaction.contactPerson)}</span>
                    </div>
                  </td>
                  <td>
                    <div className="text-gray-900 max-w-xs truncate">{interaction.subject}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{interaction.performedBy}</div>
                  </td>
                  <td>
                    <div className="text-gray-600">{interaction.duration}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${outcomeColors[interaction.outcome]}`}>
                      {formatOutcomeLabel(interaction.outcome)}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleViewInteraction(interaction)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/crm/interactions/edit/${interaction.id}`)}
                      >
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDeleteInteraction(interaction.id)}
                        className="text-red-700"
                      >
                        <Trash2 />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => {
          setShowDeleteDialog(false);
          setInteractionToDelete(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Interaction"
        message="Are you sure you want to delete this interaction? This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
