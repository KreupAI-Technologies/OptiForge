'use client'

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Linkedin, Twitter, Facebook, Instagram, Youtube, MessageCircle, Users, Heart, Share2, Link as LinkIcon, Settings, Trash2 } from 'lucide-react'
import crmService from '@/services/crm.service'
import { leadService } from '@/services/lead.service'
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog'

type Platform = 'linkedin' | 'twitter' | 'facebook' | 'instagram' | 'youtube'
const PLATFORMS: Platform[] = ['linkedin', 'twitter', 'facebook', 'instagram', 'youtube']

/**
 * Company social accounts kept in the CRM (crm_social_accounts). There is no
 * live API connection to the networks: handles and audience figures are
 * maintained by hand, and social leads are the CRM leads whose source is a
 * social network.
 */
interface SocialAccount {
  id: string
  platform: Platform
  handle: string
  connected: boolean
  followers: number
  posts: number
  engagement: number
  leads: number
  lastSync: string
}

interface SocialLead {
  id: string
  name: string
  company: string
  source: string
  status: string
  value: number
  createdAt: string
}

const ACCOUNT_FIELDS: FieldDef[] = [
  { key: 'platform', label: 'Platform', type: 'select', required: true, options: PLATFORMS },
  { key: 'handle', label: 'Account / handle', required: true, placeholder: '@company' },
  { key: 'status', label: 'Status', type: 'select', required: true, options: [
    { value: 'connected', label: 'Active' },
    { value: 'disconnected', label: 'Inactive' },
  ] },
  { key: 'followers', label: 'Followers', type: 'number', min: 0 },
  { key: 'posts', label: 'Posts', type: 'number', min: 0 },
  { key: 'engagement', label: 'Engagement rate (%)', type: 'number', min: 0 },
]

const toAccount = (row: any): SocialAccount => {
  const status = String(row.status ?? '').toLowerCase()
  return {
    id: String(row.id ?? ''),
    platform: (PLATFORMS.includes(row.platform) ? row.platform : 'linkedin') as Platform,
    handle: row.handle ?? '',
    connected: status === 'connected' || status === 'active',
    followers: Number(row.followers) || 0,
    posts: Number(row.posts) || 0,
    engagement: Number(row.engagement) || 0,
    leads: Number(row.leads) || 0,
    lastSync: row.lastSync ?? '',
  }
}

const platformOf = (source: string): Platform | null => {
  const s = source.toLowerCase()
  return PLATFORMS.find((p) => s.includes(p)) ?? (s.includes('x.com') ? 'twitter' : null)
}

const getPlatformIcon = (platform: string) => {
  switch (platform) {
    case 'linkedin': return <Linkedin className="w-5 h-5" />
    case 'twitter': return <Twitter className="w-5 h-5" />
    case 'facebook': return <Facebook className="w-5 h-5" />
    case 'instagram': return <Instagram className="w-5 h-5" />
    case 'youtube': return <Youtube className="w-5 h-5" />
    default: return <Share2 className="w-5 h-5" />
  }
}

const platformClasses: Record<string, string> = {
  linkedin: 'bg-blue-100 text-blue-600',
  twitter: 'bg-sky-100 text-sky-600',
  facebook: 'bg-indigo-100 text-indigo-600',
  instagram: 'bg-pink-100 text-pink-600',
  youtube: 'bg-red-100 text-red-600',
}

export default function SocialMediaIntegrationPage() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([])
  const [rawById, setRawById] = useState<Record<string, any>>({})
  const [socialLeads, setSocialLeads] = useState<SocialLead[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ id: string | null } | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [rows, leadsRaw] = await Promise.all([
        crmService.socialAccounts.getAll(),
        leadService.getAllLeads({ page: 1, limit: 500 }).catch(() => [] as unknown),
      ])
      const list = Array.isArray(rows) ? rows : []
      setAccounts(list.map(toAccount))
      setRawById(Object.fromEntries(list.map((r: any) => [String(r.id), r])))
      const leadRows: any[] = Array.isArray(leadsRaw) ? leadsRaw : ((leadsRaw as any)?.data ?? [])
      setSocialLeads(
        leadRows
          .map((l) => ({ l, source: String(l.leadSource ?? l.source ?? '') }))
          .filter(({ source }) => platformOf(source) || /social/i.test(source))
          .map(({ l, source }) => ({
            id: String(l.id),
            name: l.name ?? `${l.firstName ?? ''} ${l.lastName ?? ''}`.trim(),
            company: l.company ?? '',
            source,
            status: l.status ?? 'new',
            value: Number(l.estimatedValue ?? l.value ?? 0),
            createdAt: String(l.createdAt ?? '').slice(0, 10),
          })),
      )
    } catch (err) {
      setAccounts([])
      setLoadError(err instanceof Error ? err.message : 'Failed to load social accounts')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const replace = (row: any) => {
    setAccounts((prev) => (prev.some((a) => a.id === String(row.id)) ? prev.map((a) => (a.id === String(row.id) ? toAccount(row) : a)) : [...prev, toAccount(row)]))
    setRawById((prev) => ({ ...prev, [String(row.id)]: row }))
  }

  const toggleActive = async (account: SocialAccount) => {
    setActionError(null)
    try {
      replace(await crmService.socialAccounts.update(account.id, { status: account.connected ? 'disconnected' : 'connected' }))
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Update failed')
    }
  }

  const removeAccount = async (account: SocialAccount) => {
    if (!window.confirm(`Remove ${account.handle} from the CRM?`)) return
    setActionError(null)
    try {
      await crmService.socialAccounts.delete(account.id)
      setAccounts((prev) => prev.filter((a) => a.id !== account.id))
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Delete failed')
    }
  }

  const leadsFor = (platform: Platform) => socialLeads.filter((l) => platformOf(l.source) === platform).length
  const totalFollowers = accounts.reduce((sum, acc) => sum + (Number(acc.followers) || 0), 0)
  const avgEngagement = accounts.length ? accounts.reduce((sum, acc) => sum + (Number(acc.engagement) || 0), 0) / (accounts.length || 1) : 0
  const activeAccounts = accounts.filter((acc) => acc.connected).length
  const totalPosts = accounts.reduce((sum, acc) => sum + (Number(acc.posts) || 0), 0)

  return (
    <div className="min-h-screen bg-gray-50">
      {isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading accounts…</div>)}
      {(loadError || actionError) && !isLoading && (<div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError || actionError}</div>)}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg">
                <Share2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Social Media</h1>
                <p className="text-sm text-gray-600 mt-1">
                  Company social accounts and the leads they bring in. Audience figures are entered by hand; there is no live connection to the networks.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDialog({ id: null })}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-700 hover:to-purple-700 transition-all"
            >
              <LinkIcon className="w-4 h-4" />
              Add Account
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 mt-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
              <div className="text-sm text-blue-600 font-medium flex items-center gap-1"><LinkIcon className="w-3 h-3" />Active Accounts</div>
              <div className="text-2xl font-bold text-blue-900 mt-1">{activeAccounts} / {accounts.length}</div>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
              <div className="text-sm text-purple-600 font-medium flex items-center gap-1"><Users className="w-3 h-3" />Total Followers</div>
              <div className="text-2xl font-bold text-purple-900 mt-1">{totalFollowers.toLocaleString()}</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
              <div className="text-sm text-green-600 font-medium flex items-center gap-1"><Heart className="w-3 h-3" />Avg. Engagement</div>
              <div className="text-2xl font-bold text-green-900 mt-1">{avgEngagement.toFixed(1)}%</div>
            </div>
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
              <div className="text-sm text-orange-600 font-medium flex items-center gap-1"><MessageCircle className="w-3 h-3" />Total Posts</div>
              <div className="text-2xl font-bold text-orange-900 mt-1">{totalPosts}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-3">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-lg font-bold text-gray-900 mb-2">Social Accounts</h2>
          {!isLoading && accounts.length === 0 && <p className="text-sm text-gray-500">No social accounts yet. Add the company&apos;s accounts to track them here.</p>}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {accounts.map((account) => (
              <div key={account.id} className={`border-2 rounded-lg p-5 ${account.connected ? 'border-gray-200 bg-white' : 'border-gray-200 bg-gray-50 opacity-70'}`}>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${platformClasses[account.platform]}`}>{getPlatformIcon(account.platform)}</div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{account.handle}</h3>
                      <p className="text-sm text-gray-600 capitalize">{account.platform}</p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${account.connected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                    {account.connected ? '● Active' : '○ Inactive'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-3 mb-2">
                  {[
                    ['Followers', (account.followers ?? 0).toLocaleString()],
                    ['Posts', String(account.posts)],
                    ['Engagement', `${account.engagement}%`],
                    ['Leads', String(leadsFor(account.platform))],
                  ].map(([label, value]) => (
                    <div key={label} className="text-center p-2 bg-white rounded border border-gray-200">
                      <div className="text-lg font-bold text-gray-900">{value}</div>
                      <div className="text-xs text-gray-600">{label}</div>
                    </div>
                  ))}
                </div>
                <div className="text-xs text-gray-500 mb-3">
                  Figures updated: {account.lastSync ? dateTimeText(account.lastSync) : 'never'}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(account)}
                    className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${account.connected ? 'bg-orange-100 text-orange-700 hover:bg-orange-200' : 'bg-green-100 text-green-700 hover:bg-green-200'}`}
                  >
                    {account.connected ? 'Mark inactive' : 'Mark active'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialog({ id: account.id })}
                    className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                    title="Edit account and figures"
                    aria-label="Edit account and figures"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeAccount(account)}
                    className="px-3 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"
                    title="Remove account"
                    aria-label="Remove account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-bold text-gray-900">Social Leads</h2>
            <span className="px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-medium">{socialLeads.length} leads from social sources</span>
          </div>
          {!isLoading && socialLeads.length === 0 && (
            <p className="text-sm text-gray-500">No CRM leads have a social network (LinkedIn, Twitter, Facebook, Instagram, YouTube) as their source.</p>
          )}
          <div className="space-y-2">
            {socialLeads.map((lead) => {
              const platform = platformOf(lead.source)
              return (
                <div key={lead.id} className="border border-gray-200 rounded-lg p-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${platform ? platformClasses[platform] : 'bg-gray-100 text-gray-600'}`}>{getPlatformIcon(platform ?? '')}</div>
                    <div>
                      <div className="font-semibold text-gray-900">{lead.name}</div>
                      <div className="text-xs text-gray-600">
                        {[lead.company, `Source: ${lead.source}`, lead.createdAt && `Created ${lead.createdAt}`].filter(Boolean).join(' • ')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700 capitalize">{lead.status}</span>
                    <Link href={`/crm/leads/view/${lead.id}`} className="px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
                      Open lead
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {dialog && (
        <RecordFormDialog
          title={dialog.id ? 'Edit social account' : 'Add social account'}
          fields={ACCOUNT_FIELDS}
          initial={dialog.id ? rawById[dialog.id] : { platform: 'linkedin', status: 'connected' }}
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            const body = {
              ...values,
              followers: values.followers ?? 0,
              posts: values.posts ?? 0,
              engagement: values.engagement ?? 0,
              lastSync: new Date().toISOString(),
            }
            const saved = dialog.id
              ? await crmService.socialAccounts.update(dialog.id, body)
              : await crmService.socialAccounts.create(body)
            replace(saved)
            setDialog(null)
          }}
        />
      )}
    </div>
  )
}
