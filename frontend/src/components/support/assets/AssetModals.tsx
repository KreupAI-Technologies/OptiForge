'use client'

import { useState, type ReactNode } from 'react'
import { X, AlertCircle } from 'lucide-react'
import {
  supportAssets,
  HARDWARE_CATEGORIES,
  HARDWARE_CONDITIONS,
  HARDWARE_STATUSES,
  MAINTENANCE_FREQUENCIES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_TYPES,
  MOVEMENT_TYPES,
  type MaintenanceRecord,
  type MovementRecord,
  type SupportHardwareAssetRecord,
  type SupportSoftwareAssetRecord,
} from '@/services/support-assets.service'

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm'
const label = 'block text-xs font-medium text-gray-600 mb-1'

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer: ReactNode
  wide?: boolean
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className={`w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} max-h-[90vh] overflow-auto rounded-xl bg-white shadow-xl`}>
        <div className="flex items-center justify-between border-b border-gray-200 p-4">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-3">{children}</div>
        <div className="flex justify-end gap-2 border-t border-gray-200 p-4">{footer}</div>
      </div>
    </div>
  )
}

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null
  return (
    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      <AlertCircle className="h-4 w-4" /> {error}
    </div>
  )
}

function Footer({ onClose, onSave, saving, label: text }: { onClose: () => void; onSave: () => void; saving: boolean; label: string }) {
  return (
    <>
      <button onClick={onClose} className="px-4 py-2 text-sm border border-gray-300 rounded-lg">Cancel</button>
      <button onClick={onSave} disabled={saving} className="px-4 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
        {saving ? 'Saving…' : text}
      </button>
    </>
  )
}

/** Runs a save, keeping the modal open with the error when it fails. */
function useSave() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<void>) => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }
  return { saving, error, setError, run }
}

// ─── Hardware ────────────────────────────────────────────────────────────────

export function HardwareAssetModal({
  asset,
  onClose,
  onSaved,
}: {
  asset: SupportHardwareAssetRecord | null
  onClose: () => void
  onSaved: (a: SupportHardwareAssetRecord) => void
}) {
  const { saving, error, setError, run } = useSave()
  const [f, setF] = useState({
    assetTag: asset?.assetTag ?? '',
    name: asset?.name ?? '',
    category: asset?.category ?? 'Laptop',
    manufacturer: asset?.manufacturer ?? '',
    model: asset?.model ?? '',
    serialNumber: asset?.serialNumber ?? '',
    status: asset?.status ?? 'Active',
    condition: asset?.condition ?? 'Good',
    building: asset?.location?.building ?? '',
    floor: asset?.location?.floor ?? '',
    room: asset?.location?.room ?? '',
    assignee: asset?.assignedTo?.name ?? '',
    department: asset?.assignedTo?.department ?? '',
    email: asset?.assignedTo?.email ?? '',
    purchaseDate: asset?.purchase?.date ?? '',
    cost: String(asset?.purchase?.cost ?? ''),
    vendor: asset?.purchase?.vendor ?? '',
    warrantyExpiry: asset?.purchase?.warrantyExpiry ?? '',
    expectedLife: asset?.lifecycle?.expectedLife ?? '5 years',
    processor: asset?.specifications?.processor ?? '',
    ram: asset?.specifications?.ram ?? '',
    storage: asset?.specifications?.storage ?? '',
    os: asset?.specifications?.os ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const save = () =>
    run(async () => {
      if (!f.name.trim()) {
        setError('Name is required.')
        return
      }
      const cost = Number(f.cost || 0)
      if (Number.isNaN(cost) || cost < 0) {
        setError('Cost must be a positive number.')
        return
      }
      const body: Partial<SupportHardwareAssetRecord> = {
        assetTag: (f.assetTag ?? '').trim() || undefined,
        name: (f.name ?? '').trim(),
        category: f.category,
        manufacturer: f.manufacturer,
        model: f.model,
        serialNumber: f.serialNumber,
        status: f.status,
        condition: f.condition,
        location: { building: f.building, floor: f.floor, room: f.room },
        assignedTo: (f.assignee ?? '').trim() ? { name: (f.assignee ?? '').trim(), department: f.department, email: f.email } : null,
        purchase: { date: f.purchaseDate, cost, vendor: f.vendor, warrantyExpiry: f.warrantyExpiry },
        specifications: Object.fromEntries(
          Object.entries({ processor: f.processor, ram: f.ram, storage: f.storage, os: f.os }).filter(([, v]) => v),
        ),
        lifecycle: {
          age: asset?.lifecycle?.age ?? '',
          remainingLife: asset?.lifecycle?.remainingLife ?? '',
          depreciation: asset?.lifecycle?.depreciation ?? 0,
          expectedLife: f.expectedLife,
        },
        maintenance: asset?.maintenance ?? { lastService: '', nextService: '', serviceCount: 0 },
      }
      const saved = asset ? await supportAssets.hardware.update(asset.id, body) : await supportAssets.hardware.create(body)
      onSaved(saved)
    })

  return (
    <Modal wide title={asset ? `Edit ${asset.name}` : 'Add Hardware Asset'} onClose={onClose}
      footer={<Footer onClose={onClose} onSave={save} saving={saving} label={asset ? 'Save Changes' : 'Add Asset'} />}>
      <ErrorLine error={error} />
      <div className="grid grid-cols-3 gap-2">
        <div><label className={label}>Asset tag</label><input className={input} value={f.assetTag} onChange={set('assetTag')} placeholder="HW-2026-001" /></div>
        <div className="col-span-2"><label className={label}>Name *</label><input className={input} value={f.name} onChange={set('name')} /></div>
        <div><label className={label}>Category</label><select className={input} value={f.category} onChange={set('category')}>{HARDWARE_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={label}>Status</label><select className={input} value={f.status} onChange={set('status')}>{HARDWARE_STATUSES.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={label}>Condition</label><select className={input} value={f.condition} onChange={set('condition')}>{HARDWARE_CONDITIONS.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={label}>Manufacturer</label><input className={input} value={f.manufacturer} onChange={set('manufacturer')} /></div>
        <div><label className={label}>Model</label><input className={input} value={f.model} onChange={set('model')} /></div>
        <div><label className={label}>Serial number</label><input className={input} value={f.serialNumber} onChange={set('serialNumber')} /></div>
        <div><label className={label}>Building</label><input className={input} value={f.building} onChange={set('building')} /></div>
        <div><label className={label}>Floor</label><input className={input} value={f.floor} onChange={set('floor')} /></div>
        <div><label className={label}>Room</label><input className={input} value={f.room} onChange={set('room')} /></div>
        <div><label className={label}>Assigned to</label><input className={input} value={f.assignee} onChange={set('assignee')} /></div>
        <div><label className={label}>Department</label><input className={input} value={f.department} onChange={set('department')} /></div>
        <div><label className={label}>Email</label><input className={input} type="email" value={f.email} onChange={set('email')} /></div>
        <div><label className={label}>Purchase date</label><input className={input} type="date" value={f.purchaseDate} onChange={set('purchaseDate')} /></div>
        <div><label className={label}>Cost</label><input className={input} type="number" min="0" value={f.cost} onChange={set('cost')} /></div>
        <div><label className={label}>Vendor</label><input className={input} value={f.vendor} onChange={set('vendor')} /></div>
        <div><label className={label}>Warranty expiry</label><input className={input} type="date" value={f.warrantyExpiry} onChange={set('warrantyExpiry')} /></div>
        <div><label className={label}>Expected life</label><input className={input} value={f.expectedLife} onChange={set('expectedLife')} placeholder="5 years" /></div>
        <div />
        <div><label className={label}>Processor</label><input className={input} value={f.processor} onChange={set('processor')} /></div>
        <div><label className={label}>RAM</label><input className={input} value={f.ram} onChange={set('ram')} /></div>
        <div><label className={label}>Storage</label><input className={input} value={f.storage} onChange={set('storage')} /></div>
        <div><label className={label}>Operating system</label><input className={input} value={f.os} onChange={set('os')} /></div>
      </div>
    </Modal>
  )
}

export function RetireAssetModal({
  asset,
  onClose,
  onSaved,
}: {
  asset: SupportHardwareAssetRecord
  onClose: () => void
  onSaved: (a: SupportHardwareAssetRecord) => void
}) {
  const { saving, error, run } = useSave()
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState<'Retired' | 'Disposed'>('Retired')
  return (
    <Modal title={`Retire ${asset.name}`} onClose={onClose}
      footer={<Footer onClose={onClose} onSave={() => run(async () => onSaved(await supportAssets.hardware.retire(asset.id, reason, status)))} saving={saving} label="Retire Asset" />}>
      <ErrorLine error={error} />
      <p className="text-sm text-gray-600">
        The asset is unassigned, and its open maintenance jobs and movements are cancelled.
      </p>
      <div><label className={label}>Outcome</label>
        <select className={input} value={status} onChange={e => setStatus(e.target.value as 'Retired' | 'Disposed')}>
          <option value="Retired">Retired (kept in storage)</option>
          <option value="Disposed">Disposed (left the company)</option>
        </select>
      </div>
      <div><label className={label}>Reason</label><textarea className={input} rows={3} value={reason} onChange={e => setReason(e.target.value)} /></div>
    </Modal>
  )
}

// ─── Maintenance ─────────────────────────────────────────────────────────────

export function MaintenanceModal({
  assets,
  record,
  presetAssetId,
  onClose,
  onSaved,
}: {
  assets: SupportHardwareAssetRecord[]
  record?: MaintenanceRecord | null
  presetAssetId?: string
  onClose: () => void
  onSaved: (m: MaintenanceRecord) => void
}) {
  const { saving, error, setError, run } = useSave()
  const [f, setF] = useState({
    assetId: record?.assetId ?? presetAssetId ?? '',
    maintenanceType: record?.maintenanceType ?? 'Preventive',
    priority: record?.priority ?? 'Medium',
    frequency: record?.frequency ?? 'One-time',
    dueDate: record?.dueDate ?? new Date().toISOString().slice(0, 10),
    description: record?.description ?? '',
    estimatedDuration: record?.estimatedDuration ?? '',
    estimatedCost: String(record?.estimatedCost ?? ''),
    technician: record?.technician ?? '',
    team: record?.team ?? '',
    contactEmail: record?.contactEmail ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const selectable = assets.filter(a => !['Retired', 'Disposed'].includes(a.status) || a.id === f.assetId)

  const save = () =>
    run(async () => {
      if (!f.assetId) {
        setError('Choose an asset.')
        return
      }
      const body = {
        maintenanceType: f.maintenanceType,
        priority: f.priority,
        frequency: f.frequency,
        dueDate: f.dueDate,
        description: f.description || undefined,
        estimatedDuration: f.estimatedDuration || undefined,
        estimatedCost: f.estimatedCost ? Number(f.estimatedCost) : undefined,
        technician: f.technician || undefined,
        team: f.team || undefined,
        contactEmail: f.contactEmail || undefined,
      }
      onSaved(record
        ? await supportAssets.maintenance.update(record.id, body)
        : await supportAssets.maintenance.schedule({ assetId: f.assetId, ...body }))
    })

  return (
    <Modal wide title={record ? `Edit ${record.maintenanceNumber}` : 'Schedule Maintenance'} onClose={onClose}
      footer={<Footer onClose={onClose} onSave={save} saving={saving} label={record ? 'Save Schedule' : 'Schedule'} />}>
      <ErrorLine error={error} />
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-3"><label className={label}>Asset *</label>
          <select className={input} value={f.assetId} onChange={set('assetId')} disabled={!!record}>
            <option value="">Select an asset</option>
            {selectable.map(a => <option key={a.id} value={a.id}>{a.assetTag ? `${a.assetTag} — ` : ''}{a.name}</option>)}
          </select>
        </div>
        <div><label className={label}>Type</label><select className={input} value={f.maintenanceType} onChange={set('maintenanceType')}>{MAINTENANCE_TYPES.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={label}>Priority</label><select className={input} value={f.priority} onChange={set('priority')}>{MAINTENANCE_PRIORITIES.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={label}>Repeats</label><select className={input} value={f.frequency} onChange={set('frequency')}>{MAINTENANCE_FREQUENCIES.map(c => <option key={c}>{c}</option>)}</select></div>
        <div><label className={label}>Due date *</label><input className={input} type="date" value={f.dueDate} onChange={set('dueDate')} /></div>
        <div><label className={label}>Estimated duration</label><input className={input} value={f.estimatedDuration} onChange={set('estimatedDuration')} placeholder="2 hours" /></div>
        <div><label className={label}>Estimated cost</label><input className={input} type="number" min="0" value={f.estimatedCost} onChange={set('estimatedCost')} /></div>
        <div><label className={label}>Technician</label><input className={input} value={f.technician} onChange={set('technician')} /></div>
        <div><label className={label}>Team</label><input className={input} value={f.team} onChange={set('team')} /></div>
        <div><label className={label}>Contact email</label><input className={input} type="email" value={f.contactEmail} onChange={set('contactEmail')} /></div>
        <div className="col-span-3"><label className={label}>Work description</label><textarea className={input} rows={3} value={f.description} onChange={set('description')} /></div>
      </div>
    </Modal>
  )
}

export function CompleteMaintenanceModal({
  record,
  onClose,
  onSaved,
}: {
  record: MaintenanceRecord
  onClose: () => void
  onSaved: (m: MaintenanceRecord) => void
}) {
  const { saving, error, run } = useSave()
  const [actualCost, setActualCost] = useState(String(record.estimatedCost ?? ''))
  const [downtime, setDowntime] = useState('')
  const [notes, setNotes] = useState('')
  return (
    <Modal title={`Complete ${record.maintenanceNumber}`} onClose={onClose}
      footer={<Footer onClose={onClose} saving={saving} label="Mark Completed" onSave={() => run(async () => onSaved(await supportAssets.maintenance.complete(record.id, {
        actualCost: actualCost ? Number(actualCost) : undefined,
        downtimeMinutes: downtime ? Number(downtime) : undefined,
        notes: notes || undefined,
      })))} />}>
      <ErrorLine error={error} />
      {record.frequency !== 'One-time' && (
        <p className="text-sm text-gray-600">This job repeats {(record.frequency ?? '').toLowerCase()}; the next one is scheduled automatically.</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div><label className={label}>Actual cost</label><input className={input} type="number" min="0" value={actualCost} onChange={e => setActualCost(e.target.value)} /></div>
        <div><label className={label}>Downtime (minutes, blank = time since start)</label><input className={input} type="number" min="0" value={downtime} onChange={e => setDowntime(e.target.value)} /></div>
      </div>
      <div><label className={label}>Work notes</label><textarea className={input} rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></div>
    </Modal>
  )
}

// ─── Movements ───────────────────────────────────────────────────────────────

export function MovementModal({
  assets,
  onClose,
  onSaved,
}: {
  assets: SupportHardwareAssetRecord[]
  onClose: () => void
  onSaved: (m: MovementRecord) => void
}) {
  const { saving, error, setError, run } = useSave()
  const [f, setF] = useState({
    assetId: '',
    movementType: 'Transfer',
    building: '',
    floor: '',
    room: '',
    person: '',
    department: '',
    email: '',
    requestedBy: '',
    requestedByDepartment: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    notes: '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const current = assets.find(a => a.id === f.assetId)
  const needsPerson = f.movementType === 'Assignment'

  const save = () =>
    run(async () => {
      if (!f.assetId) {
        setError('Choose an asset.')
        return
      }
      if (needsPerson && !f.person.trim()) {
        setError('An assignment needs the person receiving the asset.')
        return
      }
      onSaved(await supportAssets.movements.create({
        assetId: f.assetId,
        movementType: f.movementType,
        toPlace: {
          location: f.building || undefined,
          building: f.building || undefined,
          floor: f.floor || undefined,
          room: f.room || undefined,
          person: f.person || undefined,
          department: f.department || undefined,
          email: f.email || undefined,
        },
        requestedBy: f.requestedBy || undefined,
        requestedByDepartment: f.requestedByDepartment || undefined,
        scheduledDate: f.scheduledDate || undefined,
        notes: f.notes || undefined,
      }))
    })

  return (
    <Modal wide title="New Asset Movement" onClose={onClose}
      footer={<Footer onClose={onClose} onSave={save} saving={saving} label="Create Movement" />}>
      <ErrorLine error={error} />
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2"><label className={label}>Asset *</label>
          <select className={input} value={f.assetId} onChange={set('assetId')}>
            <option value="">Select an asset</option>
            {assets.filter(a => a.status !== 'Disposed').map(a => (
              <option key={a.id} value={a.id}>{a.assetTag ? `${a.assetTag} — ` : ''}{a.name}</option>
            ))}
          </select>
        </div>
        <div><label className={label}>Type</label><select className={input} value={f.movementType} onChange={set('movementType')}>{MOVEMENT_TYPES.map(c => <option key={c}>{c}</option>)}</select></div>
        {current && (
          <p className="col-span-3 text-xs text-gray-500">
            Now at {[current.location?.building, current.location?.floor, current.location?.room].filter(Boolean).join(', ') || 'no recorded location'}
            {current.assignedTo?.name ? `, with ${current.assignedTo.name}` : ''}.
          </p>
        )}
        <div><label className={label}>To building</label><input className={input} value={f.building} onChange={set('building')} /></div>
        <div><label className={label}>Floor</label><input className={input} value={f.floor} onChange={set('floor')} /></div>
        <div><label className={label}>Room</label><input className={input} value={f.room} onChange={set('room')} /></div>
        <div><label className={label}>To person{needsPerson ? ' *' : ''}</label><input className={input} value={f.person} onChange={set('person')} /></div>
        <div><label className={label}>Department</label><input className={input} value={f.department} onChange={set('department')} /></div>
        <div><label className={label}>Email</label><input className={input} type="email" value={f.email} onChange={set('email')} /></div>
        <div><label className={label}>Requested by</label><input className={input} value={f.requestedBy} onChange={set('requestedBy')} /></div>
        <div><label className={label}>Requester department</label><input className={input} value={f.requestedByDepartment} onChange={set('requestedByDepartment')} /></div>
        <div><label className={label}>Scheduled date</label><input className={input} type="date" value={f.scheduledDate} onChange={set('scheduledDate')} /></div>
        <div className="col-span-3"><label className={label}>Notes</label><textarea className={input} rows={2} value={f.notes} onChange={set('notes')} /></div>
      </div>
    </Modal>
  )
}

// ─── Software ────────────────────────────────────────────────────────────────

export function SoftwareModal({
  software,
  onClose,
  onSaved,
}: {
  software: SupportSoftwareAssetRecord | null
  onClose: () => void
  onSaved: (s: SupportSoftwareAssetRecord) => void
}) {
  const { saving, error, setError, run } = useSave()
  const [f, setF] = useState({
    name: software?.name ?? '',
    vendor: software?.vendor ?? '',
    category: software?.category ?? 'Productivity',
    version: software?.version ?? '',
    licenseType: software?.licenseType ?? 'Subscription',
    total: String(software?.licenses?.total ?? ''),
    used: String(software?.licenses?.used ?? ''),
    perLicense: String(software?.cost?.perLicense ?? ''),
    billingCycle: software?.cost?.billingCycle ?? 'Annual',
    deploymentType: software?.deployment?.type ?? 'Cloud',
    startDate: software?.contract?.startDate ?? '',
    renewalDate: software?.contract?.renewalDate ?? '',
    contactPerson: software?.contract?.contactPerson ?? '',
    contactEmail: software?.contract?.contactEmail ?? '',
    supportLevel: software?.support?.level ?? 'Standard',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const save = () =>
    run(async () => {
      if (!f.name.trim()) {
        setError('Name is required.')
        return
      }
      const total = Number(f.total || 0)
      const used = Number(f.used || 0)
      if (used > total) {
        setError('Licences in use cannot exceed the total.')
        return
      }
      const perLicense = Number(f.perLicense || 0)
      const body: Partial<SupportSoftwareAssetRecord> = {
        name: (f.name ?? '').trim(),
        vendor: f.vendor,
        category: f.category,
        version: f.version,
        licenseType: f.licenseType,
        licenses: { total, used, available: total - used },
        cost: { perLicense, totalAnnual: Math.round(perLicense * total * 100) / 100, billingCycle: f.billingCycle },
        deployment: {
          type: f.deploymentType,
          installCount: software?.deployment?.installCount ?? used,
          lastDeployed: software?.deployment?.lastDeployed ?? '',
        },
        contract: { startDate: f.startDate, renewalDate: f.renewalDate, vendor: f.vendor, contactPerson: f.contactPerson, contactEmail: f.contactEmail },
        compliance: software?.compliance ?? { status: 'Compliant', lastAudit: '', nextAudit: '' },
        support: { level: f.supportLevel, expiryDate: f.renewalDate, supportHours: software?.support?.supportHours ?? '' },
      }
      onSaved(software ? await supportAssets.software.update(software.id, body) : await supportAssets.software.create(body))
    })

  return (
    <Modal wide title={software ? `Edit ${software.name}` : 'Add Software'} onClose={onClose}
      footer={<Footer onClose={onClose} onSave={save} saving={saving} label={software ? 'Save Changes' : 'Add Software'} />}>
      <ErrorLine error={error} />
      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2"><label className={label}>Name *</label><input className={input} value={f.name} onChange={set('name')} /></div>
        <div><label className={label}>Version</label><input className={input} value={f.version} onChange={set('version')} /></div>
        <div><label className={label}>Vendor</label><input className={input} value={f.vendor} onChange={set('vendor')} /></div>
        <div><label className={label}>Category</label>
          <select className={input} value={f.category} onChange={set('category')}>
            {['Operating System', 'Productivity', 'Development', 'Security', 'Database', 'Design', 'Communication', 'Other'].map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div><label className={label}>Licence type</label>
          <select className={input} value={f.licenseType} onChange={set('licenseType')}>
            {['Perpetual', 'Subscription', 'Volume', 'Site', 'Open Source'].map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div><label className={label}>Licences total</label><input className={input} type="number" min="0" value={f.total} onChange={set('total')} /></div>
        <div><label className={label}>Licences in use</label><input className={input} type="number" min="0" value={f.used} onChange={set('used')} /></div>
        <div><label className={label}>Cost per licence</label><input className={input} type="number" min="0" value={f.perLicense} onChange={set('perLicense')} /></div>
        <div><label className={label}>Billing cycle</label>
          <select className={input} value={f.billingCycle} onChange={set('billingCycle')}>{['Monthly', 'Annual', 'One-time'].map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <div><label className={label}>Deployment</label>
          <select className={input} value={f.deploymentType} onChange={set('deploymentType')}>{['Cloud', 'On-Premise', 'Hybrid'].map(c => <option key={c}>{c}</option>)}</select>
        </div>
        <div><label className={label}>Support level</label><input className={input} value={f.supportLevel} onChange={set('supportLevel')} /></div>
        <div><label className={label}>Contract start</label><input className={input} type="date" value={f.startDate} onChange={set('startDate')} /></div>
        <div><label className={label}>Renewal date</label><input className={input} type="date" value={f.renewalDate} onChange={set('renewalDate')} /></div>
        <div />
        <div><label className={label}>Vendor contact</label><input className={input} value={f.contactPerson} onChange={set('contactPerson')} /></div>
        <div><label className={label}>Contact email</label><input className={input} type="email" value={f.contactEmail} onChange={set('contactEmail')} /></div>
      </div>
    </Modal>
  )
}

export function LicensesModal({
  software,
  onClose,
  onSaved,
}: {
  software: SupportSoftwareAssetRecord
  onClose: () => void
  onSaved: (s: SupportSoftwareAssetRecord) => void
}) {
  const { saving, error, run } = useSave()
  const [total, setTotal] = useState(String(software.licenses?.total ?? 0))
  const [used, setUsed] = useState(String(software.licenses?.used ?? 0))
  const t = Number(total || 0)
  const u = Number(used || 0)
  return (
    <Modal title={`Licences — ${software.name}`} onClose={onClose}
      footer={<Footer onClose={onClose} saving={saving} label="Save Licences" onSave={() => run(async () => onSaved(await supportAssets.software.setLicenses(software.id, t, u)))} />}>
      <ErrorLine error={error} />
      <div className="grid grid-cols-3 gap-2">
        <div><label className={label}>Total</label><input className={input} type="number" min="0" value={total} onChange={e => setTotal(e.target.value)} /></div>
        <div><label className={label}>In use</label><input className={input} type="number" min="0" value={used} onChange={e => setUsed(e.target.value)} /></div>
        <div><label className={label}>Available</label><p className={`px-3 py-2 text-sm font-semibold ${t - u < 0 ? 'text-red-600' : 'text-green-700'}`}>{t - u}</p></div>
      </div>
      {software.cost?.perLicense ? (
        <p className="text-sm text-gray-600">Annual cost becomes {(software.cost.perLicense * t).toLocaleString()} at {software.cost.perLicense} per licence.</p>
      ) : null}
    </Modal>
  )
}

export function RenewModal({
  software,
  onClose,
  onSaved,
}: {
  software: SupportSoftwareAssetRecord
  onClose: () => void
  onSaved: (s: SupportSoftwareAssetRecord) => void
}) {
  const { saving, error, run } = useSave()
  const [months, setMonths] = useState('12')
  const [cost, setCost] = useState(String(software.cost?.perLicense ?? ''))
  return (
    <Modal title={`Renew ${software.name}`} onClose={onClose}
      footer={<Footer onClose={onClose} saving={saving} label="Renew Contract" onSave={() => run(async () => onSaved(await supportAssets.software.renew(software.id, Number(months), cost === '' ? undefined : Number(cost))))} />}>
      <ErrorLine error={error} />
      <p className="text-sm text-gray-600">
        Current renewal date: {software.contract?.renewalDate || 'not set'}. The term is added from that date, or from today if it has passed.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div><label className={label}>Term (months)</label>
          <select className={input} value={months} onChange={e => setMonths(e.target.value)}>
            {['1', '3', '6', '12', '24', '36'].map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div><label className={label}>Cost per licence</label><input className={input} type="number" min="0" value={cost} onChange={e => setCost(e.target.value)} /></div>
      </div>
    </Modal>
  )
}
