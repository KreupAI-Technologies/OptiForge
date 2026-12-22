'use client';

import { useState, useEffect } from 'react';
import { MessageSquare, Star, ThumbsUp, AlertCircle, TrendingUp, Users, Plus, X, Send } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { HrProbationService, type FeedbackCategories, type Probationer, type ProbationFeedbackRow, type ProbationRecommendation } from '@/services/hr-probation.service';

type Feedback = ProbationFeedbackRow;

const CATEGORY_KEYS: Array<keyof FeedbackCategories> = ['technicalSkills', 'communication', 'teamwork', 'initiative', 'attendance'];
const CATEGORY_LABELS: Record<keyof FeedbackCategories, string> = {
  technicalSkills: 'Technical skills',
  communication: 'Communication',
  teamwork: 'Teamwork',
  initiative: 'Initiative',
  attendance: 'Attendance & punctuality',
};

export default function Page() {
  const [selectedType, setSelectedType] = useState('all');
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [probationers, setProbationers] = useState<Probationer[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [giving, setGiving] = useState<Feedback | null>(null);
  const [giveForm, setGiveForm] = useState({
    categories: { technicalSkills: 3, communication: 3, teamwork: 3, initiative: 3, attendance: 3 } as FeedbackCategories,
    strengths: '',
    improvements: '',
    recommendation: '' as '' | ProbationRecommendation,
  });
  const [requestFormData, setRequestFormData] = useState({
    employeeId: '',
    feedbackFrom: '',
    feedbackType: '',
    dueDate: '',
    message: ''
  });

  const [rows, setRows] = useState<Feedback[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [data, staff] = await Promise.all([HrProbationService.feedback(), HrProbationService.probationers()]);
        if (!cancelled) {
          setRows(data);
          setProbationers(staff);
        }
      } catch (err) {
        if (!cancelled) { setRows([]); setLoadError(err instanceof Error ? err.message : 'Failed to load data'); }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const filteredFeedback = rows.filter(f =>
    selectedType === 'all' || f.feedbackType === selectedType
  );

  const submitted = rows.filter(f => f.status === 'submitted');
  const stats = {
    total: rows.length,
    avgRating: submitted.length ? (submitted.reduce((sum, f) => sum + (Number(f.overallRating) || 0), 0) / (submitted.length || 1)).toFixed(1) : '—',
    confirmRecommendations: rows.filter(f => f.recommendation === 'confirm').length,
    extendRecommendations: rows.filter(f => f.recommendation === 'extend').length
  };

  const getRatingColor = (rating: number) => {
    if (rating >= 4.5) return 'text-green-600';
    if (rating >= 3.5) return 'text-blue-600';
    if (rating >= 2.5) return 'text-orange-600';
    return 'text-red-600';
  };

  const handleRequestFeedback = () => {
    setRequestFormData({
      employeeId: '',
      feedbackFrom: '',
      feedbackType: '',
      dueDate: '',
      message: ''
    });
    setShowRequestModal(true);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await HrProbationService.requestFeedback({
        employeeId: requestFormData.employeeId,
        feedbackFrom: requestFormData.feedbackFrom,
        feedbackType: requestFormData.feedbackType as 'manager' | 'peer' | 'self',
        dueDate: requestFormData.dueDate || undefined,
        message: requestFormData.message || undefined,
      });
      toast({
        title: "Feedback Request Sent",
        description: `Feedback requested from ${requestFormData.feedbackFrom} for ${probationers.find(p => p.id === requestFormData.employeeId)?.name ?? 'the employee'}.`
      });
      setShowRequestModal(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast({
        title: "Request Failed",
        description: err instanceof Error ? err.message : 'Could not send the feedback request',
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Probation Feedback</h1>
          <p className="text-sm text-gray-600 mt-1">Review feedback collected during probation period</p>
        </div>
        <button
          onClick={handleRequestFeedback}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium inline-flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Request Feedback
        </button>
      </div>

      {isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Total Feedback</p>
              <p className="text-2xl font-bold text-blue-900 mt-1">{stats.total}</p>
            </div>
            <MessageSquare className="h-8 w-8 text-blue-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-purple-600">Avg Rating</p>
              <p className="text-2xl font-bold text-purple-900 mt-1">{stats.avgRating === '—' ? '—' : `${stats.avgRating} / 5`}</p>
            </div>
            <Star className="h-8 w-8 text-purple-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Confirm</p>
              <p className="text-2xl font-bold text-green-900 mt-1">{stats.confirmRecommendations}</p>
            </div>
            <ThumbsUp className="h-8 w-8 text-green-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-orange-600">Extend</p>
              <p className="text-2xl font-bold text-orange-900 mt-1">{stats.extendRecommendations}</p>
            </div>
            <AlertCircle className="h-8 w-8 text-orange-600" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3">
        <div className="flex gap-2">
          {['all', 'manager', 'peer', 'self'].map(type => (
            <button
              key={type}
              onClick={() => setSelectedType(type)}
              className={`px-4 py-2 rounded-lg font-medium text-sm ${
                selectedType === type
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filteredFeedback.map(feedback => (
          <div key={feedback.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{feedback.employeeName}</h3>
                <p className="text-sm text-gray-600">{feedback.designation} • {feedback.department}</p>
                <p className="text-xs text-gray-500 mt-1">Feedback by: {feedback.feedbackFrom} ({feedback.feedbackType})</p>
              </div>
              <div className="text-right">
                <div className={`text-3xl font-bold ${feedback.status === 'submitted' ? getRatingColor(feedback.overallRating) : 'text-gray-300'}`}>
                  {feedback.status === 'submitted' ? feedback.overallRating : '—'}
                </div>
                <div className="flex items-center gap-1 mt-1">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`h-4 w-4 ${
                        i < Math.floor(feedback.overallRating)
                          ? 'fill-yellow-400 text-yellow-400'
                          : 'text-gray-300'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {feedback.status === 'requested' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-yellow-50 p-3">
                <p className="text-sm text-yellow-800">
                  Waiting for feedback{feedback.dueDate ? `, due ${feedback.dueDate}` : ''}.{feedback.message ? ` "${feedback.message}"` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGiving(feedback);
                    setGiveForm({ categories: { technicalSkills: 3, communication: 3, teamwork: 3, initiative: 3, attendance: 3 }, strengths: '', improvements: '', recommendation: '' });
                  }}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Give feedback
                </button>
              </div>
            ) : (
            <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-2">
              {Object.entries(feedback.categories ?? {}).map(([category, rating]) => (
                <div key={category} className="text-center">
                  <p className="text-xs text-gray-500 uppercase mb-1">
                    {category.replace(/([A-Z])/g, ' $1').trim()}
                  </p>
                  <div className="flex items-center justify-center gap-1">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3 w-3 ${
                          i < rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-sm font-semibold text-green-900 mb-2">Strengths</p>
                <p className="text-sm text-green-800">{feedback.strengths}</p>
              </div>
              <div className="bg-orange-50 rounded-lg p-3">
                <p className="text-sm font-semibold text-orange-900 mb-2">Areas for Improvement</p>
                <p className="text-sm text-orange-800">{feedback.improvements}</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-gray-200">
              <span className={`px-3 py-1 text-sm font-semibold rounded ${
                feedback.recommendation === 'confirm' ? 'bg-green-100 text-green-700' :
                feedback.recommendation === 'extend' ? 'bg-orange-100 text-orange-700' :
                'bg-red-100 text-red-700'
              }`}>
                Recommendation: {(feedback.recommendation ?? '').charAt(0).toUpperCase() + (feedback.recommendation ?? '').slice(1)}
              </span>
              <span className="text-xs text-gray-500">Submitted on {feedback.submittedDate}</span>
            </div>
            </>
            )}
          </div>
        ))}
      </div>

      {/* Give Feedback Modal */}
      {giving && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!giveForm.recommendation) return;
              setIsSubmitting(true);
              try {
                await HrProbationService.submitFeedback(giving.id, {
                  categories: giveForm.categories,
                  strengths: giveForm.strengths,
                  improvements: giveForm.improvements,
                  recommendation: giveForm.recommendation,
                });
                toast({ title: 'Feedback submitted', description: `Feedback for ${giving.employeeName} saved.` });
                setGiving(null);
                setReloadKey((k) => k + 1);
              } catch (err) {
                toast({ title: 'Could not submit', description: err instanceof Error ? err.message : 'Failed', variant: 'destructive' });
              } finally {
                setIsSubmitting(false);
              }
            }}
            className="bg-white rounded-lg shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-3"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Give feedback</h2>
                <p className="text-sm text-gray-600">{giving.employeeName} · {giving.feedbackType} feedback requested from {giving.feedbackFrom}</p>
              </div>
              <button type="button" onClick={() => setGiving(null)} className="text-gray-400 hover:text-gray-600"><X className="h-6 w-6" /></button>
            </div>
            {CATEGORY_KEYS.map((k) => (
              <label key={k} className="flex items-center justify-between gap-3 text-sm text-gray-800">
                {CATEGORY_LABELS[k]}
                <select
                  value={giveForm.categories[k]}
                  onChange={(e) => setGiveForm({ ...giveForm, categories: { ...giveForm.categories, [k]: Number(e.target.value) } })}
                  className="rounded-lg border border-gray-300 px-3 py-1"
                >
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            ))}
            <label className="block text-sm font-semibold text-gray-900">
              Strengths
              <textarea value={giveForm.strengths} onChange={(e) => setGiveForm({ ...giveForm, strengths: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal" />
            </label>
            <label className="block text-sm font-semibold text-gray-900">
              Areas for improvement
              <textarea value={giveForm.improvements} onChange={(e) => setGiveForm({ ...giveForm, improvements: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal" />
            </label>
            <label className="block text-sm font-semibold text-gray-900">
              Recommendation <span className="text-red-500">*</span>
              <select required value={giveForm.recommendation} onChange={(e) => setGiveForm({ ...giveForm, recommendation: e.target.value as ProbationRecommendation })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 font-normal">
                <option value="">Select…</option>
                <option value="confirm">Confirm</option>
                <option value="extend">Extend probation</option>
                <option value="terminate">Terminate</option>
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setGiving(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{isSubmitting ? 'Saving…' : 'Submit feedback'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Request Feedback Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-3 py-2 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Request Probation Feedback</h2>
                <p className="text-sm text-gray-600 mt-1">Request feedback for an employee on probation</p>
              </div>
              <button
                onClick={() => setShowRequestModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="p-6 space-y-3">
              {/* Employee */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">
                  Employee on probation <span className="text-red-500">*</span>
                </label>
                <select
                  value={requestFormData.employeeId}
                  onChange={(e) => setRequestFormData({...requestFormData, employeeId: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                >
                  <option value="">{probationers.length ? 'Select…' : 'Nobody is on probation'}</option>
                  {probationers.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.employeeCode})</option>
                  ))}
                </select>
              </div>

              {/* Feedback Details */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Request Feedback From <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={requestFormData.feedbackFrom}
                    onChange={(e) => setRequestFormData({...requestFormData, feedbackFrom: e.target.value})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Reviewer name"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-900 mb-2">
                    Feedback Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={requestFormData.feedbackType}
                    onChange={(e) => setRequestFormData({...requestFormData, feedbackType: e.target.value})}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="">Select type</option>
                    <option value="manager">Manager Feedback</option>
                    <option value="peer">Peer Feedback</option>
                    <option value="self">Self Assessment</option>
                  </select>
                </div>
              </div>

              {/* Due Date */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">
                  Due Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={requestFormData.dueDate}
                  onChange={(e) => setRequestFormData({...requestFormData, dueDate: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Message */}
              <div>
                <label className="block text-sm font-semibold text-gray-900 mb-2">
                  Message (Optional)
                </label>
                <textarea
                  value={requestFormData.message}
                  onChange={(e) => setRequestFormData({...requestFormData, message: e.target.value})}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  rows={4}
                  placeholder="Add any additional instructions or context for the feedback request..."
                />
              </div>

              {/* Info Box */}
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <div className="flex gap-3">
                  <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-blue-900">Feedback Request Guidelines</p>
                    <ul className="text-xs text-blue-800 mt-2 space-y-1 list-disc list-inside">
                      <li>The reviewer will receive an email notification with the feedback form</li>
                      <li>They will be asked to rate the employee on multiple criteria</li>
                      <li>Feedback should be constructive and specific</li>
                      <li>All feedback is confidential and used for probation assessment only</li>
                    </ul>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {isSubmitting ? 'Sending…' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
