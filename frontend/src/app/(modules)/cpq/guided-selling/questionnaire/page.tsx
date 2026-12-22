'use client'

import { useState } from 'react'
import { ClipboardList, Download, Play } from 'lucide-react'
import { PricingCrud, FieldDef, ColumnDef, opts } from '@/components/cpq/PricingCrud'
import { Field, inputCls, Shell } from '@/components/cpq/CpqUi'
import { exportToCsv } from '@/lib/export'
import { guidedSellingCrud, QuestionnaireQuestion, QuestionnaireResponse, SalesQuestionnaire } from '@/services/cpq/cpq-guided-selling.service'
import { errorText } from '@/services/cpq/http'

const QTYPES = opts({ single_choice: 'Single choice', multiple_choice: 'Multiple choice', text: 'Text', number: 'Number', scale: 'Scale 1-5' })

const fields: FieldDef[] = [
  { key: 'name', label: 'Questionnaire name', type: 'text', required: true },
  { key: 'industry', label: 'Industry', type: 'text' },
  { key: 'productCategory', label: 'Product category', type: 'text' },
  {
    key: 'questions',
    label: 'Questions',
    type: 'rows',
    required: true,
    columns: [
      { key: 'questionText', label: 'Question' },
      { key: 'questionType', label: 'Type', type: 'select', options: QTYPES },
      { key: 'options', label: 'Choices: label=score; …' },
      { key: 'isRequired', label: 'Required', type: 'select', options: opts({ true: 'Yes', false: 'No' }) },
    ],
    help: 'Choices apply to choice questions, e.g. "Small=1; Medium=2; Large=3". Scores add up to the response score.',
  },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
]

const columns: ColumnDef[] = [
  { label: 'Questionnaire', render: (r) => r.name },
  { label: 'Industry', render: (r) => r.industry ?? '' },
  { label: 'Questions', render: (r) => String((r.questions ?? []).length) },
  { label: 'Completed', render: (r) => String(r.completionCount ?? 0) },
]

const toText = (o: QuestionnaireQuestion['options']) => (o ?? []).map((x) => (x.score != null ? `${x.label}=${x.score}` : x.label)).join('; ')
const fromText = (t: unknown) =>
  String(t ?? '')
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const [label, score] = x.split('=').map((y) => y.trim())
      const value = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      return score !== undefined && score !== '' && Number.isFinite(Number(score)) ? { value, label, score: Number(score) } : { value, label }
    })

/** Choice lists are edited as text; the list view carries the text form. */
const resource = {
  ...guidedSellingCrud.questionnaires,
  list: async () =>
    (await guidedSellingCrud.questionnaires.list()).map((q) => ({
      ...q,
      raw: q.questions,
      questions: (q.questions ?? []).map((x) => ({ ...x, options: toText(x.options), isRequired: String(!!x.isRequired) })),
    })),
}

type Listed = SalesQuestionnaire & { raw?: QuestionnaireQuestion[] }

/** Walks a customer through a questionnaire and stores the answers. */
function RunQuestionnaire({ questionnaire, onClose, onDone }: { questionnaire: Listed; onClose: () => void; onDone: (r: QuestionnaireResponse) => void }) {
  const questions = [...(questionnaire.raw ?? [])].sort((a, b) => a.order - b.order)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (id: string, v: unknown) => setAnswers((a) => ({ ...a, [id]: v }))
  return (
    <Shell
      title={questionnaire.name}
      subtitle="Answers are saved as a questionnaire response"
      onClose={onClose}
      busy={busy}
      error={error}
      wide
      submitLabel="Save answers"
      onSubmit={async () => {
        const missing = questions.find((q) => q.isRequired && (answers[q.questionId] === undefined || answers[q.questionId] === '' || (Array.isArray(answers[q.questionId]) && !(answers[q.questionId] as unknown[]).length)))
        if (missing) return setError(`Answer "${missing.questionText}"`)
        setBusy(true)
        setError(null)
        try {
          const res = await guidedSellingCrud.submitResponse({
            questionnaireId: questionnaire.id,
            responses: questions.map((q) => ({ questionId: q.questionId, questionText: q.questionText, answer: answers[q.questionId] ?? null })),
          })
          onDone(res)
          onClose()
        } catch (err) {
          setError(errorText(err))
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="space-y-3">
        {questions.map((q) => (
          <Field key={q.questionId} label={`${q.questionText}${q.isRequired ? ' *' : ''}`}>
            {q.questionType === 'single_choice' && (
              <select className={inputCls} value={String(answers[q.questionId] ?? '')} onChange={(e) => set(q.questionId, e.target.value)}>
                <option value="">Select…</option>
                {(q.options ?? []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
            {q.questionType === 'multiple_choice' && (
              <div className="mt-1 flex flex-wrap gap-3 font-normal">
                {(q.options ?? []).map((o) => {
                  const list = (answers[q.questionId] as string[] | undefined) ?? []
                  return (
                    <label key={o.value} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={list.includes(o.value)}
                        onChange={(e) => set(q.questionId, e.target.checked ? [...list, o.value] : list.filter((x) => x !== o.value))}
                      />
                      {o.label}
                    </label>
                  )
                })}
              </div>
            )}
            {(q.questionType === 'text' || q.questionType === 'number' || q.questionType === 'scale') && (
              <input
                className={inputCls}
                type={q.questionType === 'text' ? 'text' : 'number'}
                min={q.questionType === 'scale' ? 1 : undefined}
                max={q.questionType === 'scale' ? 5 : undefined}
                value={String(answers[q.questionId] ?? '')}
                onChange={(e) => set(q.questionId, q.questionType === 'text' ? e.target.value : e.target.value === '' ? '' : Number(e.target.value))}
              />
            )}
          </Field>
        ))}
        {questions.length === 0 && <p className="text-sm text-gray-500">This questionnaire has no questions.</p>}
      </div>
    </Shell>
  )
}

export default function QuestionnairePage() {
  const [running, setRunning] = useState<Listed | null>(null)
  const [last, setLast] = useState<string | null>(null)
  return (
    <>
      <PricingCrud<Listed>
        title="Needs Questionnaires"
        subtitle="Discovery questions that score a customer's needs"
        noun="questionnaire"
        resource={resource as never}
        fields={fields}
        columns={columns}
        defaults={{ isActive: true, questions: [{ questionType: 'single_choice', isRequired: 'true' }] }}
        csvName="cpq-questionnaires"
        search={(r) => `${r.name} ${r.industry ?? ''} ${r.productCategory ?? ''}`}
        rowLabel={(r) => `Questionnaire ${r.name}`}
        toolbar={last ? <p className="mb-3 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800"><ClipboardList className="h-4 w-4" />{last}</p> : null}
        beforeSave={(d) => ({
          ...d,
          questions: (d.questions ?? []).map((q: Record<string, unknown>, i: number) => ({
            questionId: String(q.questionId ?? `q${i + 1}`),
            questionText: String(q.questionText ?? ''),
            questionType: (q.questionType as string) || 'text',
            options: fromText(q.options),
            isRequired: q.isRequired === 'true' || q.isRequired === true,
            order: i + 1,
          })),
        })}
        rowActions={(r) => [
          ...(r.isActive
            ? [{ label: 'Start questionnaire', icon: <Play className="inline h-4 w-4" />, run: () => setRunning(r) }]
            : []),
          {
            label: 'Export responses',
            icon: <Download className="inline h-4 w-4" />,
            done: `Responses of ${r.name} exported`,
            run: async () => {
              const rows = await guidedSellingCrud.responses(r.id)
              exportToCsv(
                `cpq-questionnaire-${r.name}`,
                rows.map((x) => ({
                  answered: x.createdAt,
                  by: x.completedBy ?? '',
                  customer: x.customerId ?? '',
                  score: x.totalScore ?? '',
                  answers: (x.responses ?? []).map((a) => `${a.questionText}: ${Array.isArray(a.answer) ? (a.answer ?? []).join('/') : String(a.answer ?? '')}`).join(' | '),
                })),
              )
            },
          },
        ]}
      />
      {running && (
        <RunQuestionnaire
          questionnaire={running}
          onClose={() => setRunning(null)}
          onDone={(res) => setLast(`Answers saved${res.totalScore != null ? `; score ${res.totalScore}` : ''}`)}
        />
      )}
    </>
  )
}
