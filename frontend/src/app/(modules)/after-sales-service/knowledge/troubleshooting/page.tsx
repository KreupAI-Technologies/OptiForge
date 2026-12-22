'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { Wrench, Search, AlertCircle, CheckCircle, Clock, Zap, Plus, ChevronDown, ChevronUp, Lightbulb, Target, BookOpen, ThumbsDown, Edit, Trash2 } from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import { AfterSalesKnowledgeService, KbGuide, apiErrorMessage } from '@/services/after-sales-knowledge.service';

interface TroubleshootingGuide {
  id: string;
  title: string;
  symptoms: string[];
  causes: string[];
  solutions: string[];
  difficulty: 'easy' | 'medium' | 'hard';
  timeEstimate: number; // in minutes
  category: string;
  relatedProducts: string[];
  successRate: number; // percentage
  views: number;
  helpful: number;
  unhelpful: number;
  createdDate: string;
  updatedDate: string;
  requiresService: boolean;
}

function mapTroubleshootingGuide(r: KbGuide): TroubleshootingGuide {
  return {
    id: r.id,
    title: r.title,
    symptoms: r.symptoms?.length ? r.symptoms : r.symptom ? [r.symptom] : [],
    causes: r.causes ?? [],
    solutions: r.steps ?? [],
    difficulty: r.difficulty ?? 'medium',
    timeEstimate: Number(r.timeEstimateMinutes ?? 0) || 0,
    category: r.category ?? 'General',
    relatedProducts: r.relatedProducts ?? [],
    successRate: Number(r.successRate ?? 0),
    views: Number(r.views ?? 0),
    helpful: Number(r.helpful ?? 0),
    unhelpful: Number(r.unhelpful ?? 0),
    createdDate: r.createdAt,
    updatedDate: r.updatedAt,
    requiresService: Boolean(r.requiresService),
  };
}

interface GuideForm {
  title: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  timeEstimate: string;
  symptoms: string;
  causes: string;
  steps: string;
  relatedProducts: string;
  requiresService: boolean;
}

const EMPTY_GUIDE: GuideForm = {
  title: '',
  category: 'Refrigeration',
  difficulty: 'medium',
  timeEstimate: '',
  symptoms: '',
  causes: '',
  steps: '',
  relatedProducts: '',
  requiresService: false,
};

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export default function TroubleshootingPage() {
  const { toast } = useToast();
  const [guides, setGuides] = useState<TroubleshootingGuide[]>([]);
  const [myVotes, setMyVotes] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<GuideForm>(EMPTY_GUIDE);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'recent' | 'helpful' | 'views'>('helpful');

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [rows, votes] = await Promise.all([
        AfterSalesKnowledgeService.listGuides(),
        AfterSalesKnowledgeService.myGuideVotes().catch(() => ({})),
      ]);
      setGuides(rows.map(mapTroubleshootingGuide));
      setMyVotes(votes);
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Failed to load troubleshooting guides'));
      setGuides([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patch = (id: string, changes: Partial<TroubleshootingGuide>) =>
    setGuides((prev) => prev.map((g) => (g.id === id ? { ...g, ...changes } : g)));

  const toggle = async (guide: TroubleshootingGuide) => {
    if (expandedId === guide.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(guide.id);
    try {
      const fresh = await AfterSalesKnowledgeService.viewGuide(guide.id);
      patch(guide.id, { views: Number(fresh.views) });
    } catch {
      /* a missed view count is not worth interrupting the reader */
    }
  };

  const handleVote = async (guide: TroubleshootingGuide, helpful: boolean) => {
    setBusyId(guide.id);
    try {
      const res = await AfterSalesKnowledgeService.voteGuide(guide.id, helpful);
      patch(guide.id, {
        helpful: res.helpful,
        unhelpful: res.unhelpful,
        successRate: Number(res.successRate ?? guide.successRate),
      });
      setMyVotes((prev) => ({ ...prev, [guide.id]: res.myVote }));
    } catch (err) {
      toast({ title: 'Vote not recorded', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async (guide: TroubleshootingGuide) => {
    if (!window.confirm(`Remove the guide "${guide.title}"?`)) return;
    setBusyId(guide.id);
    try {
      await AfterSalesKnowledgeService.archiveGuide(guide.id);
      setGuides((prev) => prev.filter((g) => g.id !== guide.id));
      toast({ title: 'Guide removed' });
    } catch (err) {
      toast({ title: 'Could not remove the guide', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_GUIDE);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (g: TroubleshootingGuide) => {
    setEditingId(g.id);
    setForm({
      title: g.title,
      category: g.category,
      difficulty: g.difficulty,
      timeEstimate: g.timeEstimate ? String(g.timeEstimate) : '',
      symptoms: (g.symptoms ?? []).join('\n'),
      causes: (g.causes ?? []).join('\n'),
      steps: (g.solutions ?? []).join('\n'),
      relatedProducts: (g.relatedProducts ?? []).join(', '),
      requiresService: g.requiresService,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const symptoms = lines(form.symptoms);
    const steps = lines(form.steps);
    if ((form.title ?? '').trim().length < 3) return setFormError('The title needs at least 3 characters.');
    if (!symptoms.length) return setFormError('List at least one symptom.');
    if (!steps.length) return setFormError('List at least one solution step.');
    const minutes = parseInt(form.timeEstimate, 10);
    const body = {
      title: (form.title ?? '').trim(),
      category: (form.category ?? '').trim() || 'General',
      difficulty: form.difficulty,
      timeEstimateMinutes: Number.isFinite(minutes) && minutes >= 0 ? minutes : undefined,
      symptoms,
      causes: lines(form.causes),
      steps,
      relatedProducts: (form.relatedProducts ?? '').split(',').map((p) => p.trim()).filter(Boolean),
      requiresService: form.requiresService,
    };
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        const row = mapTroubleshootingGuide(await AfterSalesKnowledgeService.updateGuide(editingId, body));
        patch(editingId, row);
        toast({ title: 'Guide updated' });
      } else {
        const row = mapTroubleshootingGuide(await AfterSalesKnowledgeService.createGuide(body));
        setGuides((prev) => [row, ...prev]);
        toast({ title: 'Guide published' });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Could not save the guide'));
    } finally {
      setSaving(false);
    }
  };

  const categories = Array.from(new Set(['Refrigeration', 'Cooking', 'Laundry', 'Dishwashing', 'Technology', ...guides.map((g) => g.category)])).sort();
  const difficulties = ['easy', 'medium', 'hard'];

  const filteredGuides = useMemo(() => {
    const filtered = guides.filter(guide => {
      const matchesSearch = (guide.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (guide.symptoms ?? []).some(s => s.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesCategory = selectedCategory === 'all' || guide.category === selectedCategory;
      const matchesDifficulty = selectedDifficulty === 'all' || guide.difficulty === selectedDifficulty;
      return matchesSearch && matchesCategory && matchesDifficulty;
    });

    // Sort
    if (sortBy === 'helpful') {
      filtered.sort((a, b) => b.helpful - a.helpful);
    } else if (sortBy === 'views') {
      filtered.sort((a, b) => b.views - a.views);
    } else {
      filtered.sort((a, b) => new Date(b.updatedDate).getTime() - new Date(a.updatedDate).getTime());
    }

    return filtered;
  }, [guides, searchTerm, selectedCategory, selectedDifficulty, sortBy]);

  const stats = {
    total: guides.length,
    easy: guides.filter(g => g.difficulty === 'easy').length,
    medium: guides.filter(g => g.difficulty === 'medium').length,
    hard: guides.filter(g => g.difficulty === 'hard').length,
    avgSuccessRate: guides.length ? (guides.reduce((sum, g) => sum + (Number(g.successRate) || 0), 0) / (guides.length || 1)).toFixed(0) : '0'
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'easy': return 'bg-green-100 text-green-700';
      case 'medium': return 'bg-yellow-100 text-yellow-700';
      case 'hard': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
            <Wrench className="h-8 w-8 text-emerald-600" />
            Troubleshooting Guide
          </h1>
          <p className="text-gray-600 mt-1">Diagnose and resolve common appliance issues</p>
        </div>
        <button
          onClick={openCreate}
          className="bg-emerald-600 text-white px-3 py-2 rounded-lg font-medium hover:bg-emerald-700 transition-colors flex items-center gap-2 shadow-md"
        >
          <Plus className="h-5 w-5" />
          New Guide
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-3">
        <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Guides</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{stats.total}</p>
            </div>
            <div className="bg-blue-100 p-3 rounded-lg">
              <BookOpen className="h-6 w-6 text-blue-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Easy</p>
              <p className="text-3xl font-bold text-green-600 mt-2">{stats.easy}</p>
            </div>
            <div className="bg-green-100 p-3 rounded-lg">
              <Lightbulb className="h-6 w-6 text-green-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Medium</p>
              <p className="text-3xl font-bold text-yellow-600 mt-2">{stats.medium}</p>
            </div>
            <div className="bg-yellow-100 p-3 rounded-lg">
              <Target className="h-6 w-6 text-yellow-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Hard</p>
              <p className="text-3xl font-bold text-red-600 mt-2">{stats.hard}</p>
            </div>
            <div className="bg-red-100 p-3 rounded-lg">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Success</p>
              <p className="text-3xl font-bold text-emerald-600 mt-2">{stats.avgSuccessRate}%</p>
            </div>
            <div className="bg-emerald-100 p-3 rounded-lg">
              <CheckCircle className="h-6 w-6 text-emerald-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 shadow-sm">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3 bg-gray-50 px-4 py-2 rounded-lg border border-gray-200">
            <Search className="h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by symptom, issue, or title..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 bg-transparent outline-none text-gray-900 placeholder-gray-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Category</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="all">All Categories</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Difficulty</label>
              <select
                value={selectedDifficulty}
                onChange={(e) => setSelectedDifficulty(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="all">All Levels</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard / Requires Service</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 bg-white hover:border-gray-300"
              >
                <option value="helpful">Most Helpful</option>
                <option value="views">Most Viewed</option>
                <option value="recent">Recently Updated</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Troubleshooting Guides */}
      <div className="space-y-2">
        {filteredGuides.map((guide) => (
          <div key={guide.id} className="bg-white rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden">
            <button
              onClick={() => toggle(guide)}
              className="w-full px-3 py-2 flex items-start justify-between hover:bg-gray-50 transition-colors text-left"
            >
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-lg font-semibold text-gray-900">{guide.title}</h3>
                  <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${getDifficultyColor(guide.difficulty)}`}>
                    {(guide.difficulty ?? '').toUpperCase()}
                  </span>
                  {guide.requiresService && (
                    <span className="bg-red-100 text-red-700 text-xs font-medium px-2 py-1 rounded">May Need Service</span>
                  )}
                </div>
                <p className="text-sm text-gray-600 mb-2">{guide.symptoms.slice(0, 2).join(' • ')}</p>
                <div className="flex items-center gap-3 text-sm text-gray-600">
                  <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-medium">{guide.category}</span>
                  <div className="flex items-center gap-1">
                    <Clock className="h-4 w-4" />
                    {guide.timeEstimate} min
                  </div>
                  <div className="flex items-center gap-1">
                    <CheckCircle className="h-4 w-4" />
                    {guide.successRate}% success
                  </div>
                  <div className="text-gray-500">{guide.views} views</div>
                </div>
              </div>

              <div className="ml-6">
                {expandedId === guide.id ? (
                  <ChevronUp className="h-6 w-6 text-gray-400" />
                ) : (
                  <ChevronDown className="h-6 w-6 text-gray-400" />
                )}
              </div>
            </button>

            {expandedId === guide.id && (
              <div className="px-6 py-2 bg-gray-50 border-t border-gray-200 space-y-3">
                <div>
                  <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <AlertCircle className="h-5 w-5 text-yellow-600" />
                    Common Symptoms
                  </h4>
                  <ul className="space-y-2">
                    {(guide.symptoms ?? []).map((symptom, idx) => (
                      <li key={idx} className="text-sm text-gray-700 flex items-start gap-2">
                        <span className="text-yellow-600 mt-1">•</span>
                        {symptom}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <Lightbulb className="h-5 w-5 text-blue-600" />
                    Possible Causes
                  </h4>
                  <ul className="space-y-2">
                    {(guide.causes ?? []).map((cause, idx) => (
                      <li key={idx} className="text-sm text-gray-700 flex items-start gap-2">
                        <span className="text-blue-600 mt-1">•</span>
                        {cause}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    <Zap className="h-5 w-5 text-emerald-600" />
                    Step-by-Step Solutions
                  </h4>
                  <ol className="space-y-2">
                    {(guide.solutions ?? []).map((solution, idx) => (
                      <li key={idx} className="text-sm text-gray-700 flex items-start gap-3">
                        <span className="bg-emerald-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs flex-shrink-0">{idx + 1}</span>
                        <span>{solution}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-3">
                  <p className="text-sm text-gray-600 mb-2"><strong>Related Products:</strong></p>
                  <div className="flex flex-wrap gap-2">
                    {(guide.relatedProducts ?? []).map(product => (
                      <span key={product} className="bg-gray-200 text-gray-800 text-xs font-medium px-3 py-1 rounded">
                        {product}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEdit(guide)}
                      className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-amber-100 text-amber-700 text-sm font-medium"
                    >
                      <Edit className="h-4 w-4" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleArchive(guide)}
                      disabled={busyId === guide.id}
                      className="flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-red-100 text-red-600 text-sm font-medium"
                    >
                      <Trash2 className="h-4 w-4" />
                      Remove
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-gray-600">Was this helpful?</p>
                    <button
                      onClick={() => handleVote(guide, true)}
                      disabled={busyId === guide.id}
                      className={`flex items-center gap-1 px-3 py-2 rounded-lg text-green-600 transition-colors text-sm font-medium ${myVotes[guide.id] === true ? 'bg-green-100' : 'hover:bg-green-100'}`}
                    >
                      <CheckCircle className="h-4 w-4" />
                      Yes ({guide.helpful})
                    </button>
                    <button
                      onClick={() => handleVote(guide, false)}
                      disabled={busyId === guide.id}
                      className={`flex items-center gap-1 px-3 py-2 rounded-lg text-red-600 transition-colors text-sm font-medium ${myVotes[guide.id] === false ? 'bg-red-100' : 'hover:bg-red-100'}`}
                    >
                      <ThumbsDown className="h-4 w-4" />
                      No ({guide.unhelpful})
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}

        {isLoading && (
          <div className="bg-white rounded-lg border border-gray-200 p-8 text-center text-gray-500 shadow-sm">Loading guides…</div>
        )}
        {loadError && !isLoading && (
          <div className="bg-white rounded-lg border border-red-200 p-6 text-center shadow-sm">
            <p className="text-red-700 font-medium mb-3">{loadError}</p>
            <button onClick={load} className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium">Retry</button>
          </div>
        )}
        {!isLoading && !loadError && filteredGuides.length === 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center shadow-sm">
            <Wrench className="h-12 w-12 text-gray-300 mb-2" />
            <p className="text-gray-600 font-medium">No troubleshooting guides found</p>
            <p className="text-gray-500 text-sm">Try adjusting your search or filters</p>
          </div>
        )}
      </div>
      <ModalWrapper isOpen={formOpen} onClose={() => !saving && setFormOpen(false)} title={editingId ? 'Edit Guide' : 'New Troubleshooting Guide'} size="xl">
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Title *</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={300} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Category</label>
              <input list="guide-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={100} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              <datalist id="guide-categories">
                {categories.map((c) => <option key={c} value={c} />)}
              </datalist>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Difficulty</label>
              <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as GuideForm['difficulty'] })} className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white">
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Time estimate (min)</label>
              <input type="number" min={0} value={form.timeEstimate} onChange={(e) => setForm({ ...form, timeEstimate: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Symptoms * (one per line)</label>
            <textarea value={form.symptoms} onChange={(e) => setForm({ ...form, symptoms: e.target.value })} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Possible causes (one per line)</label>
            <textarea value={form.causes} onChange={(e) => setForm({ ...form, causes: e.target.value })} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Solution steps * (one per line, in order)</label>
            <textarea value={form.steps} onChange={(e) => setForm({ ...form, steps: e.target.value })} rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Related products (comma separated)</label>
            <input value={form.relatedProducts} onChange={(e) => setForm({ ...form, relatedProducts: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={form.requiresService} onChange={(e) => setForm({ ...form, requiresService: e.target.checked })} />
            May need a service visit
          </label>
          {formError && <p className="text-sm text-red-600">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-60">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Publish guide'}
            </button>
          </div>
        </form>
      </ModalWrapper>
    </div>
  );
}
