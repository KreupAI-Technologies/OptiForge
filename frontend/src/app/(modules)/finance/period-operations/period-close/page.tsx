'use client'

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { CheckCircle, Clock, AlertTriangle, Lock } from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { FinanceBankingService } from '@/services/finance-banking.service'

interface CloseTask {
  id: string
  task: string
  status: 'pending' | 'in_progress' | 'completed' | 'blocked'
  assignedTo: string
  dueDate: string
}

export default function PeriodClosePage() {
  const [tasks, setTasks] = useState<CloseTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentPeriod, setCurrentPeriod] = useState<{ id: string; name: string } | null>(null)
  const [closing, setClosing] = useState(false)
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const periods = await FinanceService.getFinancialPeriods()
      const list = Array.isArray(periods) ? periods : []
      // Pick the current (or most recent open) period and derive its
      // closing checklist into the task list the JSX renders.
      const byStart = [...list].sort((a: any, b: any) => String(a?.startDate ?? '').localeCompare(String(b?.startDate ?? '')))
            // Periods close in order, so the one to work on is the earliest open one.
            const current =
                byStart.find((p: any) => String(p?.status).toLowerCase() === 'open') ||
                list.find((p: any) => p?.isCurrent) ||
                list[0]
      setCurrentPeriod(
        current
          ? { id: String(current.id), name: current.periodName ?? current.periodCode ?? 'Current Period' }
          : null,
      )
      const checklist: any[] = Array.isArray(current?.closingChecklist)
        ? current.closingChecklist
        : []
      const mapped: CloseTask[] = checklist.map((c: any, i: number) => ({
        id: String(i + 1),
        task: c?.taskName ?? c?.task ?? `Task ${i + 1}`,
        status: c?.completed ? 'completed' : 'pending',
        assignedTo: c?.completed ? (c?.completedBy ?? 'Done') : 'Not done yet',
        dueDate: current?.endDate ?? new Date().toISOString().slice(0, 10),
      }))
      setTasks(mapped)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load period close data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // No dedicated close endpoint; PATCH period status to Closed.
  const handleClosePeriod = async () => {
    if (!currentPeriod) {
      setActionMessage({ type: 'error', text: 'No open period available to close.' })
      return
    }
    if (!confirm(`Close period "${currentPeriod.name}"? Posted transactions will be locked.`)) return
    setClosing(true)
    setActionMessage(null)
    try {
      await FinanceBankingService.closePeriod(currentPeriod.id)
      setActionMessage({ type: 'success', text: `Period "${currentPeriod.name}" closed.` })
      await load()
    } catch (e: any) {
      setActionMessage({ type: 'error', text: e?.message ?? 'Failed to close period.' })
    } finally {
      setClosing(false)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle className="h-4 w-4 text-green-600" />
      case 'in_progress': return <Clock className="h-4 w-4 text-blue-600" />
      case 'blocked': return <AlertTriangle className="h-4 w-4 text-red-600" />
      default: return <Clock className="h-4 w-4 text-gray-400" />
    }
  }

  const completedTasks = tasks.filter(t => t.status === 'completed').length
  const progress = tasks.length ? (completedTasks / tasks.length) * 100 : 0

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Period-End Closing</h1>
          <p className="text-gray-600 mt-1">Month-end close checklist and procedures</p>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-900">{currentPeriod ? `${currentPeriod.name} Close Progress` : 'Close Progress'}</h2>
            <span className="text-xl font-semibold text-gray-900">{progress.toFixed(0)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-4 mb-2">
            <div className="bg-blue-600 h-4 rounded-full" style={{ width: `${progress}%` }} />
          </div>

          <div className="space-y-2">
            {tasks.map((task) => (
              <div key={task.id} className={`p-3 rounded-lg border-2 ${task.status === 'completed' ? 'bg-green-50 border-green-200' :
                  task.status === 'in_progress' ? 'bg-blue-50 border-blue-200' :
                    task.status === 'blocked' ? 'bg-red-50 border-red-200' :
                      'bg-gray-50 border-gray-200'
                }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {getStatusIcon(task.status)}
                    <div>
                      <p className="font-semibold text-gray-900">{task.task}</p>
                      <p className="text-sm text-gray-600">{task.assignedTo} • Due: {dateText(task.dueDate, 'en-IN')}</p>
                    </div>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${task.status === 'completed' ? 'bg-green-100 text-green-700' :
                      task.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                        'bg-gray-100 text-gray-700'
                    }`}>
                    {(task.status ?? '').replace('_', ' ').toUpperCase()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {actionMessage && (
            <div className={`mt-3 rounded-lg px-3 py-2 text-sm ${actionMessage.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
              {actionMessage.text}
            </div>
          )}
          <Button
            onClick={handleClosePeriod}
            disabled={closing || !currentPeriod}
            className="mt-3 w-full"
          >
            <Lock />
            {closing ? 'Closing…' : 'Close Period'}
          </Button>
        </div>
      </div>
    </div>
  )
}
