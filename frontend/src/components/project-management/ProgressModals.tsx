import { Button } from '@/components/ui/button';
import { progressComparison, progressReport, type ProgressReportEntry } from './progress-report';

import { useEffect, useState } from 'react';
import { AttachmentsService, Attachment } from '@/services/attachments.service';
import {
  X,
  Shield,
  Target,
  CheckCircle,
  Clock,
  AlertCircle,
  Download,
  BarChart2,
  PieChart,
  ArrowRight,
  MoreHorizontal,
} from 'lucide-react';

export function UpdateProgressModal({ isOpen, onClose, onUpdate }: any) {
  const [progress, setProgress] = useState(0);
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Update Progress</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Progress (%)</label><input type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="w-full" /><p className="text-center text-xl font-semibold mt-3">{progress}%</p></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onUpdate({ progress })}>Update</Button></div></div></div>);
}

export function AddMilestoneProgressModal({ isOpen, onClose, onAdd }: any) {
  const [data, setData] = useState({ milestone: '', status: 'Not Started', completionDate: '' });
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Add Milestone Progress</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3 space-y-2"><div><label className="block text-sm font-medium mb-1">Milestone</label><input type="text" value={data.milestone} onChange={(e) => setData({ ...data, milestone: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div><div><label className="block text-sm font-medium mb-1">Status</label><select value={data.status} onChange={(e) => setData({ ...data, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm"><option>Not Started</option><option>In Progress</option><option>Completed</option></select></div><div><label className="block text-sm font-medium mb-1">Completion Date</label><input type="date" value={data.completionDate} onChange={(e) => setData({ ...data, completionDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" /></div></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onAdd(data)}>Add</Button></div></div></div>);
}

export function LogActivityModal({ isOpen, onClose, onLog }: any) {
  const [activity, setActivity] = useState('');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-2xl"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Log Activity</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Activity Description</label><textarea value={activity} onChange={(e) => setActivity(e.target.value)} rows={5} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" placeholder="Describe the work completed..." /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onLog({ activity })}>Log</Button></div></div></div>);
}

export function ViewProgressReportModal({ isOpen, onClose, pending = [], onReview, entries = [] }: any) {
  if (!isOpen) return null;
  const report = progressReport(entries as ProgressReportEntry[]);

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-3 py-2 flex justify-between items-center shrink-0 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Project Progress Report</h2>
              <p className="text-gray-600 text-sm">Generated on {new Date().toLocaleDateString()}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-orange-600/50 p-2 rounded-lg transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-3 overflow-y-auto custom-scrollbar flex-1 bg-gray-50">
          {/* Executive Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-sm text-gray-500 font-medium mb-1">Overall Progress</p>
              <span className="text-xl font-semibold text-gray-900">
                {report.overallProgress == null ? '—' : `${report.overallProgress}%`}
              </span>
              <div className="w-full bg-gray-100 rounded-full h-1.5 mt-3">
                <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${report.overallProgress ?? 0}%` }}></div>
              </div>
              <p className="text-xs text-gray-400 mt-2">Mean of each work package&apos;s latest entry</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-sm text-gray-500 font-medium mb-1">Labour (30 days)</p>
              <span className="text-xl font-semibold text-gray-900">{report.last30.labour}</span>
              <p className="text-xs text-gray-400 mt-2">{report.last30.hours} hours over {report.last30.entries} entries</p>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-sm text-gray-500 font-medium mb-1">Entries by Status</p>
              <div className="text-sm text-gray-700 space-y-0.5 mt-1">
                {Object.keys(report.byStatus).length === 0 && <p className="text-gray-400">No entries yet</p>}
                {Object.entries(report.byStatus).map(([k, v]) => (
                  <p key={k}>{k}: <span className="font-semibold">{v}</span></p>
                ))}
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <p className="text-sm text-gray-500 font-medium mb-1">Safety Incidents (30 days)</p>
              <div className="flex items-end gap-2">
                <span className="text-xl font-semibold text-gray-900">{report.last30.incidents}</span>
                <Shield className={`w-6 h-6 mb-1 ${report.last30.incidents ? 'text-red-500' : 'text-green-500'}`} />
              </div>
              <p className="text-xs text-gray-400 mt-2">{report.last30.photos} site photos logged</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
            {/* Main Content Area */}
            <div className="lg:col-span-2 space-y-2">
              {/* Work packages */}
              <div className="bg-white rounded-lg border border-gray-100 p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Work Packages
                </h3>
                {(report.packages ?? []).length === 0 && <p className="text-sm text-gray-500">No progress recorded yet.</p>}
                <div className="space-y-2">
                  {(report.packages ?? []).map((pkg) => (
                    <div key={pkg.name} className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                      <div className="flex justify-between items-center text-sm mb-1">
                        <span className="font-semibold text-gray-900">{pkg.name}</span>
                        <span className="text-gray-500">{pkg.percent}% · {pkg.lastDate}</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${pkg.percent >= 100 ? 'bg-green-500' : 'bg-blue-500'}`}
                          style={{ width: `${pkg.percent}%` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Activity Log */}
              <div className="bg-white rounded-lg border border-gray-100 p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Recent Entries
                </h3>
                {(report.recent ?? []).length === 0 && <p className="text-sm text-gray-500">No entries yet.</p>}
                <div className="space-y-2">
                  {(report.recent ?? []).map((act) => (
                    <div key={act.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium text-gray-900">{act.activity}</p>
                        <p className="text-xs text-gray-500">Reported by {act.reportedBy} · {act.status}</p>
                      </div>
                      <span className="text-xs text-gray-400">{act.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Sidebar Content */}
            <div className="space-y-2">
              {/* Issues */}
              <div className="bg-white rounded-lg border border-gray-100 p-3">
                <h3 className="font-semibold text-gray-900 mb-2">Reported Issues</h3>
                {(report.issues ?? []).length === 0 && <p className="text-sm text-gray-500">No issues reported.</p>}
                <div className="space-y-2">
                  {(report.issues ?? []).map((issue) => (
                    <div key={issue.id} className="p-3 bg-yellow-50 text-yellow-800 rounded-lg text-sm border border-yellow-100 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-semibold">{issue.workPackage || 'Site'} · {issue.date}</p>
                        <p className="text-xs mt-1">{issue.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Approvals */}
              <div className="bg-white rounded-lg border border-gray-100 p-3">
                <h3 className="font-semibold text-gray-900 mb-2">Pending Approvals</h3>
                <ul className="space-y-2">
                  {(pending as Array<{ id: string; label: string }>).length === 0 && (
                    <li className="text-sm text-gray-500">Nothing waiting for approval.</li>
                  )}
                  {(pending as Array<{ id: string; label: string }>).map((item) => (
                    <li key={item.id} className="flex items-center justify-between text-sm p-2 hover:bg-gray-50 rounded">
                      <span className="text-gray-700">{item.label}</span>
                      <button onClick={() => onReview?.(item.id)} className="text-blue-600 hover:text-blue-800 text-xs font-medium">Approve</button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-white border-t border-gray-200 px-3 py-2 flex justify-between items-center rounded-b-lg shrink-0">
          <div className="text-xs text-gray-500">
            Figures from this project's daily progress entries
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={() => window.print()}>
              <Download /> Download PDF
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompareProgressModal({ isOpen, onClose, entries = [], target = null }: any) {
  if (!isOpen) return null;

  const comparisonData = progressComparison(entries as ProgressReportEntry[], target ?? null);
  const stalled = comparisonData.filter((c) => c.status === 'Stalled').length;
  const meanGain = comparisonData.length
    ? Math.round(comparisonData.reduce((sum, c) => sum + (Number(c.gain) || 0), 0) / (comparisonData.length || 1))
    : null;
  const atTarget = comparisonData.filter((c) => c.status === 'Complete' || c.status === 'On Target').length;
  const tone = (status: string) =>
    status === 'Complete' || status === 'On Target'
      ? 'bg-green-100 text-green-700'
      : status === 'Stalled'
        ? 'bg-red-100 text-red-700'
        : 'bg-yellow-100 text-yellow-700';

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center shrink-0 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Progress Comparison</h2>
              <p className="text-gray-600 text-sm">
                Latest completion per work package{target != null ? ` against the ${target}% target` : ''}, and the last 7 days
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-teal-600/50 p-2 rounded-lg transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 overflow-y-auto custom-scrollbar flex-1 bg-gray-50">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">At or Above Target</span>
                <Clock className="w-4 h-4 text-teal-600" />
              </div>
              <span className="text-xl font-semibold text-gray-900">{atTarget} / {comparisonData.length}</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">Mean Gain (7 days)</span>
                <PieChart className="w-4 h-4 text-purple-600" />
              </div>
              <span className="text-xl font-semibold text-gray-900">{meanGain == null ? '—' : `+${meanGain} pts`}</span>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">Stalled Packages</span>
                <BarChart2 className="w-4 h-4 text-blue-600" />
              </div>
              <span className="text-xl font-semibold text-gray-900">{stalled}</span>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-100 mb-2">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Work Package Completion</h3>
            {comparisonData.length === 0 && <p className="text-sm text-gray-500">No progress recorded yet.</p>}
            <div className="space-y-2">
              {comparisonData.map((item) => (
                <div key={item.name}>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="font-medium text-gray-700">{item.name}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded ${tone(item.status)}`}>
                      {item.status} ({item.actual}%)
                    </span>
                  </div>
                  <div className="relative h-4 bg-gray-100 rounded-full overflow-hidden">
                    {target != null && (
                      <div className="absolute top-0 bottom-0 bg-gray-200 border-r-2 border-gray-400 z-10" style={{ width: `${target}%` }}></div>
                    )}
                    <div className="absolute top-0 bottom-0 rounded-full z-20 opacity-80 bg-teal-500" style={{ width: `${item.actual}%` }}></div>
                  </div>
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>Now: {item.actual}% · a week ago: {item.weekAgo}%</span>
                    {target != null && <span>Target: {target}%</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white border-t border-gray-200 px-3 py-2 flex justify-end shrink-0 rounded-b-lg">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

export function SetKPIsModal({ isOpen, onClose, onSet, initial }: any) {
  const [kpis, setKpis] = useState({ targetProgress: 80, taskCompletion: 90, budgetVariance: 5 });
  useEffect(() => {
    if (isOpen && initial) {
      setKpis({ targetProgress: initial.targetProgress, taskCompletion: initial.taskCompletion, budgetVariance: initial.budgetVariance });
    }
  }, [isOpen, initial]);
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center shrink-0 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-2">
            <Target className="text-gray-900 h-4 w-4" />
            <h2 className="text-base font-semibold text-gray-900">Set KPIs</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-indigo-600/50 p-1 rounded transition-colors"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Target Progress (%)</label>
            <input type="number" value={kpis.targetProgress} onChange={(e) => setKpis({ ...kpis, targetProgress: Number(e.target.value) })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            <p className="text-xs text-gray-500 mt-1">Weekly progress target</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Task Completion Target (%)</label>
            <input type="number" value={kpis.taskCompletion} onChange={(e) => setKpis({ ...kpis, taskCompletion: Number(e.target.value) })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Budget Variance Threshold (%)</label>
            <input type="number" value={kpis.budgetVariance} onChange={(e) => setKpis({ ...kpis, budgetVariance: Number(e.target.value) })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            <p className="text-xs text-gray-500 mt-1">Max allowed deviation before alert</p>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t shrink-0 rounded-b-lg">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSet(kpis)}>Set KPIs</Button>
        </div>
      </div>
    </div>
  );
}

export function FilterProgressModal({ isOpen, onClose, onApply }: any) {
  const [filters, setFilters] = useState({ dateRange: 'all', status: 'all' });
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center shrink-0 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-2">
            <MoreHorizontal className="text-gray-900 h-4 w-4" />
            <h2 className="text-base font-semibold text-gray-900">Filter Progress</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-yellow-600/50 p-1 rounded transition-colors"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
              <select value={filters.dateRange} onChange={(e) => setFilters({ ...filters, dateRange: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="Submitted">Submitted</option>
                <option value="Approved">Approved</option>
              </select>
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t shrink-0 rounded-b-lg">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onApply(filters)}>Apply Filters</Button>
        </div>
      </div>
    </div>
  );
}

export function ExportProgressModal({ isOpen, onClose, onExport }: any) {
  const [format, setFormat] = useState('PDF');
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center shrink-0 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-2">
            <Download className="text-gray-900 h-4 w-4" />
            <h2 className="text-base font-semibold text-gray-900">Export Progress</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-emerald-600/50 p-1 rounded transition-colors"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">Export Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="PDF">PDF Report</option>
            <option value="Excel">Excel Spreadsheet</option>
            <option value="CSV">CSV Data</option>
            <option value="PPT">PowerPoint Presentation</option>
          </select>
          <p className="text-xs text-gray-500 mt-2">The report will include all currently filtered data.</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t shrink-0 rounded-b-lg">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onExport({ format })}>
            <Download /> Export
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AddPhotoModal({ isOpen, onClose, onAdd, entryId }: any) {
  const [files, setFiles] = useState<File[]>([]);
  const [existing, setExisting] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setFiles([]);
    if (isOpen && entryId) AttachmentsService.list('pm_progress_entry', entryId).then(setExisting).catch(() => setExisting([]));
  }, [isOpen, entryId]);
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl">
        <div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Progress Photos</h2>
          <button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-3 space-y-3">
          {existing.length > 0 && (
            <ul className="text-sm space-y-1">
              {existing.map((a) => (
                <li key={a.id}>
                  <a href={AttachmentsService.downloadUrl(a.id)} target="_blank" rel="noreferrer" className="text-cyan-700 hover:underline">{a.fileName}</a>
                </li>
              ))}
            </ul>
          )}
          <label className="block border-2 border-dashed rounded-lg p-3 text-center cursor-pointer">
            <span className="px-4 py-2 bg-cyan-600 text-white rounded-lg inline-block">Choose Photos</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
            {files.length > 0 && <p className="text-sm text-gray-600 mt-3">{files.map((f) => f.name).join(', ')}</p>}
          </label>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!files.length || busy}
            onClick={async () => { setBusy(true); try { await onAdd(files); } finally { setBusy(false); } }}
          >
            {busy ? 'Uploading…' : 'Upload'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ViewTimelineModal({ isOpen, onClose, events = [], onDetails }: any) {
  if (!isOpen) return null;

  const timelineEvents: Array<{ id: string; date: string; title: string; type: string; desc: string; status: string }> = events;

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] flex flex-col">
        <div className="px-3 py-2 flex justify-between items-center shrink-0 rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Project Timeline</h2>
              <p className="text-gray-600 text-sm">Visual Roadmap</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-pink-600/50 p-2 rounded-lg transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 overflow-y-auto custom-scrollbar flex-1 bg-gray-50">
          {/* Timeline Container */}
          <div className="relative">
            {/* Vertical Line */}
            <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gray-200"></div>

            <div className="space-y-2">
              {timelineEvents.length === 0 && <p className="text-sm text-gray-500">No progress recorded yet.</p>}
              {timelineEvents.map((event, index) => (
                <div key={index} className="relative flex items-start gap-3 group">
                  {/* Date Bubble */}
                  <div className="flex flex-col items-center shrink-0 w-16 z-10">
                    <div className={`w - 4 h rounded full border white sm mb 2 ${event.status === 'Done' ? 'bg-green-500' :
                        event.status === 'Active' ? 'bg-blue-500' : 'bg-gray-300'
                      } `}>
                    </div>
                    <span className="text-xs font-semibold text-gray-500 capitalize">{event.date}</span>
                  </div>

                  {/* Event Card */}
                  <div className="flex-1 bg-white p-3 rounded-lg border border-gray-100 relative">
                    {/* Arrow pointing to line */}
                    <div className="absolute top-4 -left-2 w-4 h-4 bg-white rotate-45 border-l border-b border-gray-100"></div>

                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-gray-900">{event.title}</h3>
                        {event.type === 'Milestone' && <Target className="w-4 h-4 text-pink-600" />}
                        {event.type === 'Phase' && <BarChart2 className="w-4 h-4 text-blue-600 rotate-90" />}
                      </div>
                      <span className={`px - 2 py 1 rounded text xs font medium uppercase ${event.status === 'Done' ? 'bg-green-50 text-green-700' :
                          event.status === 'Active' ? 'bg-blue-50 text-blue-700' : 'bg-gray-100 text-gray-600'
                        } `}>
                        {event.status}
                      </span>
                    </div>
                    <p className="text-gray-600 text-sm mb-2">{event.desc}</p>

                    {/* Progress Line for Active/Done items */}
                    {event.status !== 'Pending' && (
                      <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                        <div className={`h - full rounded ${event.status === 'Done' ? 'bg-green-500 w-full' : 'bg-blue-500 w-1/2'} `}></div>
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-end">
                      <button onClick={() => onDetails?.(event.id)} className="text-xs font-medium text-gray-500 hover:text-gray-900 flex items-center gap-1">
                        Details <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white border-t border-gray-200 px-3 py-2 flex justify-end shrink-0 rounded-b-lg">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}

export function ShareProgressModal({ isOpen, onClose, onShare }: any) {
  const [email, setEmail] = useState('');
  if (!isOpen) return null;
  return (<div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3"><div className="bg-white rounded-lg w-full max-w-md"><div className="px-3 py-2 flex justify-between items-center bg-white border-b border-gray-200 text-gray-900"><h2 className="text-base font-semibold text-gray-900">Share Progress</h2><button onClick={onClose} className="text-gray-900"><X className="h-4 w-4" /></button></div><div className="p-3"><label className="block text-sm font-medium mb-2">Share with</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" placeholder="email@example.com" /></div><div className="bg-gray-50 px-3 py-2 flex justify-end space-x-3 border-t"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => onShare({ email })}>Share</Button></div></div></div>);
}

export function ViewDetailsModal({ isOpen, onClose, progress }: any) {
  if (!isOpen || !progress) return null;
  const rows: Array<[string, unknown]> = [
    ['Date', progress.date], ['Work package', progress.workPackage], ['Activity', progress.activity],
    ['Planned work', progress.plannedWork], ['Actual work', progress.actualWork], ['Completion', `${progress.completionPercent ?? 0}%`],
    ['Labour deployed', progress.laborDeployed], ['Hours worked', progress.hoursWorked], ['Materials', progress.materialUsed],
    ['Equipment', progress.equipmentUsed], ['Issues', progress.issues], ['Weather', progress.weather],
    ['Safety incidents', progress.safetyIncidents], ['Photos', progress.photos], ['Reported by', progress.reportedBy],
    ['Status', progress.status], ['Submitted by', progress.submittedBy], ['Approved by', progress.approvedBy], ['Review notes', progress.reviewNotes],
  ];
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="bg-gray-600 px-3 py-2 flex justify-between items-center">
          <h2 className="text-base font-semibold text-white">Progress Details</h2>
          <button onClick={onClose} className="text-white"><X className="h-4 w-4" /></button>
        </div>
        <dl className="p-3 grid grid-cols-3 gap-x-3 gap-y-2 text-sm overflow-y-auto">
          {rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-gray-500">{k}</dt>
              <dd className="col-span-2 text-gray-900 whitespace-pre-wrap">{String(v)}</dd>
            </div>
          ))}
        </dl>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}
