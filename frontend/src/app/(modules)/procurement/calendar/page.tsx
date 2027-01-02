'use client'

import { Button, buttonVariants } from '@/components/ui/button';
import React, { useState, useEffect } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Truck,
  FileText,
  Clock,
  CheckCircle,
  MapPin,
  User,
  Plus,
  Search,
  Download,
  Settings,
  List,
  X,
  Edit,
  Trash2,
  Eye,
} from 'lucide-react';
import Link from 'next/link'
import { procurementCalendarService, UpsertCalendarEventPayload } from '@/services/procurement-calendar.service'
import { purchaseOrderService } from '@/services/purchase-order.service'
import { exportToCsv } from '@/lib/export'
import { rowMatches } from '@/lib/row-search'
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

type CalendarEventView = {
  id: string
  title: string
  type: string
  date: Date
  time?: string
  vendor?: string
  description?: string
  location?: string
  items?: number
  value?: number
  status?: string
  priority?: string
  /** Set for delivery dates taken from open purchase orders (read-only here). */
  poId?: string
}

const toDateInput = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Add or edit a calendar event (procurement/calendar-events). */
function EventForm({
  initial,
  onCancel,
  onSaved,
}: {
  initial?: CalendarEventView
  onCancel: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    title: initial?.title ?? '',
    type: initial?.type ?? 'delivery',
    priority: initial?.priority ?? 'medium',
    eventDate: initial ? toDateInput(initial.date) : toDateInput(new Date()),
    time: initial?.time ?? '',
    vendor: initial?.vendor ?? '',
    location: initial?.location ?? '',
    description: initial?.description ?? '',
    value: initial?.value != null ? String(initial.value) : '',
  })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.eventDate) {
      setErr('Title and date are required')
      return
    }
    setSaving(true)
    setErr(null)
    const payload: UpsertCalendarEventPayload = {
      title: (form.title ?? '').trim(),
      type: form.type,
      priority: form.priority,
      eventDate: form.eventDate,
      time: form.time || undefined,
      vendor: form.vendor || undefined,
      location: form.location || undefined,
      description: form.description || undefined,
      value: form.value === '' ? undefined : Number(form.value),
    }
    try {
      if (initial?.id) await procurementCalendarService.updateEvent(initial.id, payload)
      else await procurementCalendarService.createEvent({ ...payload, status: 'scheduled' })
      onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to save the event')
      setSaving(false)
    }
  }

  const input = 'w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500'
  return (
    <form onSubmit={submit} className="p-3 space-y-2">
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Event Title *</label>
        <input value={form.title} onChange={(e) => set('title', e.target.value)} className={input} placeholder="Enter event title" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Event Type</label>
          <select value={form.type} onChange={(e) => set('type', e.target.value)} className={input}>
            <option value="delivery">Delivery</option>
            <option value="rfq">RFQ Deadline</option>
            <option value="contract">Contract</option>
            <option value="meeting">Meeting</option>
            <option value="inspection">Inspection</option>
            <option value="payment">Payment</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
          <ListSelect list="priority_basic" value={form.priority} onChange={(e) => set('priority', e.target.value)} className={input} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Date *</label>
          <input type="date" value={form.eventDate} onChange={(e) => set('eventDate', e.target.value)} className={input} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Time</label>
          <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} className={input} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Vendor</label>
          <input value={form.vendor} onChange={(e) => set('vendor', e.target.value)} className={input} placeholder="Vendor name" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Value ({currencySign()})</label>
          <input type="number" min={0} value={form.value} onChange={(e) => set('value', e.target.value)} className={input} />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
        <input value={form.location} onChange={(e) => set('location', e.target.value)} className={input} placeholder="Enter location" />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
        <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={2} className={input} />
      </div>
      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : initial?.id ? 'Save Event' : 'Add Event'}
        </Button>
        <Button variant="outline" type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

// Known event-type styles; anything else falls back to a neutral style.
const KNOWN_TYPES = ['delivery', 'rfq', 'contract', 'meeting', 'inspection', 'payment']

export default function ProcurementCalendar() {
  const [searchTerm, setSearchTerm] = useState('')
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'list'>('month')
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [showEventModal, setShowEventModal] = useState(false)
  const [selectedEvent, setSelectedEvent] = useState<any>(null)
  const [filterType, setFilterType] = useState('all')
  const [events, setEvents] = useState<CalendarEventView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editing, setEditing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [showPoDeliveries, setShowPoDeliveries] = useState(true)
  const [poEvents, setPoEvents] = useState<CalendarEventView[]>([])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShowPoDeliveries(window.localStorage.getItem('procurement-calendar-po-deliveries') !== 'off')
    }
  }, [])

  const loadEvents = React.useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const rows = await procurementCalendarService.getEvents()
      setEvents(
        (rows || []).map((r) => ({
          id: r.id,
          title: r.title,
          type: KNOWN_TYPES.includes((r.type || '').toLowerCase()) ? (r.type || '').toLowerCase() : 'meeting',
          date: r.eventDate ? new Date(`${String(r.eventDate).slice(0, 10)}T00:00:00`) : new Date(),
          time: r.time,
          vendor: r.vendor,
          description: r.description,
          location: r.location,
          items: r.items != null ? Number(r.items) : undefined,
          value: r.value != null ? Number(r.value) : undefined,
          status: r.status,
          priority: r.priority,
        })),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load events')
    } finally {
      setLoading(false)
    }
    // Expected deliveries of open purchase orders.
    try {
      const { data } = await purchaseOrderService.getAllPurchaseOrders()
      setPoEvents(
        data
          .filter((po) => ['Approved', 'Sent to Vendor', 'Partially Received'].includes(po.status) && po.deliveryDate)
          .map((po) => ({
            id: `po-${po.id}`,
            poId: po.id,
            title: `Delivery due: ${po.poNumber}`,
            type: 'delivery',
            date: new Date(`${po.deliveryDate}T00:00:00`),
            vendor: po.vendorName,
            value: po.totalAmount,
            items: (po.items ?? []).length || undefined,
            status: po.status,
            priority: 'medium',
          })),
      )
    } catch {
      setPoEvents([])
    }
  }, [])

  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  const allEvents = showPoDeliveries ? [...events, ...poEvents] : events

  const closeModal = () => {
    setShowEventModal(false)
    setSelectedEvent(null)
    setEditing(false)
    setActionError(null)
  }

  const deleteSelected = async () => {
    if (!selectedEvent?.id || !window.confirm(`Delete "${selectedEvent.title}"?`)) return
    try {
      await procurementCalendarService.deleteEvent(selectedEvent.id)
      closeModal()
      await loadEvents()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to delete the event')
    }
  }

  const completeSelected = async () => {
    if (!selectedEvent?.id) return
    try {
      await procurementCalendarService.updateEvent(selectedEvent.id, { status: 'completed' })
      closeModal()
      await loadEvents()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to update the event')
    }
  }

  const downloadEvents = () =>
    exportToCsv(
      'procurement-calendar',
      allEvents
        .filter((e) => filterType === 'all' || e.type === filterType)
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .map((e) => ({
          date: toDateInput(e.date),
          time: e.time ?? '',
          title: e.title,
          type: e.type,
          vendor: e.vendor ?? '',
          location: e.location ?? '',
          value: e.value ?? '',
          status: e.status ?? '',
          priority: e.priority ?? '',
          source: e.poId ? 'purchase order' : 'calendar',
        })),
    )

  const eventTypes = {
    delivery: { color: 'bg-blue-100 text-blue-700 border-blue-200', icon: Truck },
    rfq: { color: 'bg-purple-100 text-purple-700 border-purple-200', icon: FileText },
    contract: { color: 'bg-green-100 text-green-700 border-green-200', icon: FileText },
    meeting: { color: 'bg-amber-100 text-amber-700 border-amber-200', icon: User },
    inspection: { color: 'bg-teal-100 text-teal-700 border-teal-200', icon: CheckCircle },
    payment: { color: 'bg-red-100 text-red-700 border-red-200', icon: Clock },
  }

  const shownDay = selectedDate ?? new Date()

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const firstDay = new Date(year, month, 1)
    const lastDay = new Date(year, month + 1, 0)
    const daysInMonth = lastDay.getDate()
    const startingDayOfWeek = firstDay.getDay()

    const days = []

    // Previous month days
    const prevMonthLastDay = new Date(year, month, 0).getDate()
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      days.push({
        date: prevMonthLastDay - i,
        isCurrentMonth: false,
        fullDate: new Date(year, month - 1, prevMonthLastDay - i),
      })
    }

    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({
        date: i,
        isCurrentMonth: true,
        fullDate: new Date(year, month, i),
      })
    }

    // Next month days
    const remainingDays = 42 - days.length
    for (let i = 1; i <= remainingDays; i++) {
      days.push({
        date: i,
        isCurrentMonth: false,
        fullDate: new Date(year, month + 1, i),
      })
    }

    return days
  }

  const getEventsForDate = (date: Date) => {
    return allEvents.filter((e) => rowMatches(e, searchTerm)).filter(event =>
      event.date.getDate() === date.getDate() &&
      event.date.getMonth() === date.getMonth() &&
      event.date.getFullYear() === date.getFullYear() &&
      (filterType === 'all' || event.type === filterType)
    )
  }

  const navigateMonth = (direction: 'prev' | 'next') => {
    if (viewMode === 'week' || viewMode === 'day') {
      const step = (direction === 'prev' ? -1 : 1) * (viewMode === 'week' ? 7 : 1)
      const day = new Date(shownDay.getFullYear(), shownDay.getMonth(), shownDay.getDate() + step)
      setSelectedDate(day)
      setCurrentMonth(new Date(day.getFullYear(), day.getMonth(), 1))
      return
    }
    setCurrentMonth(prev => {
      const newDate = new Date(prev.getFullYear(), prev.getMonth(), 1)
      if (direction === 'prev') {
        newDate.setMonth(prev.getMonth() - 1)
      } else {
        newDate.setMonth(prev.getMonth() + 1)
      }
      return newDate
    })
  }

  const dayLabel = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(shownDay.getFullYear(), shownDay.getMonth(), shownDay.getDate() - shownDay.getDay() + i)
    return { date: d.getDate(), isCurrentMonth: true, fullDate: d }
  })
  const monthDays = getDaysInMonth(currentMonth)
  const days = viewMode === 'week' ? weekDays : monthDays
  const monthYear =
    viewMode === 'day'
      ? dayLabel(shownDay)
      : viewMode === 'week'
        ? `${dayLabel(weekDays[0].fullDate)} to ${dayLabel(weekDays[6].fullDate)}`
        : currentMonth.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  // Day and list view show the events one under the other.
  const listedEvents = (viewMode === 'day' ? [shownDay] : monthDays.filter((d) => d.isCurrentMonth).map((d) => d.fullDate)).flatMap(getEventsForDate)

  const upcomingEvents = allEvents
    .filter(e => rowMatches(e, searchTerm) && e.date >= new Date() && (filterType === 'all' || e.type === filterType))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 5)

  const EventModal = () => (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg max-w-2xl w-full mx-3">
        <div className="p-3 border-b">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold">
              {editing ? 'Edit Event' : selectedEvent ? 'Event Details' : 'Add New Event'}
            </h3>
            <Button
              variant="ghost"
              size="icon"
              onClick={closeModal}
            >
              <X />
            </Button>
          </div>
        </div>

        {selectedEvent && !editing ? (
          <div className="p-3">
            {actionError && <div className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>}
            <div className="mb-2">
              <div className={`inline-flex items-center gap-2 px-1.5 py-0.5 rounded text-xs font-medium ${
                eventTypes[selectedEvent.type as keyof typeof eventTypes].color
              }`}>
                {React.createElement(eventTypes[selectedEvent.type as keyof typeof eventTypes].icon, {
                  className: 'h-4 w-4'
                })}
                {(selectedEvent.type ?? '').charAt(0).toUpperCase() + (selectedEvent.type ?? '').slice(1)}
              </div>
            </div>

            <h2 className="text-base font-semibold mb-2">{selectedEvent.title}</h2>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm text-gray-500">Date & Time</label>
                  <p className="font-medium">
                    {selectedEvent.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}{selectedEvent.time ? ` at ${selectedEvent.time}` : ''}
                  </p>
                </div>
                <div>
                  <label className="text-sm text-gray-500">Status</label>
                  <p className="font-medium capitalize">{selectedEvent.status}</p>
                </div>
              </div>

              {selectedEvent.vendor && (
                <div>
                  <label className="text-sm text-gray-500">Vendor</label>
                  <p className="font-medium">{selectedEvent.vendor}</p>
                </div>
              )}

              {selectedEvent.location && (
                <div>
                  <label className="text-sm text-gray-500">Location</label>
                  <p className="font-medium flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    {selectedEvent.location}
                  </p>
                </div>
              )}

              {selectedEvent.value && (
                <div>
                  <label className="text-sm text-gray-500">Value</label>
                  <p className="font-medium text-base">{currencySign()}{(selectedEvent.value ?? 0).toLocaleString('en-IN')}</p>
                </div>
              )}

              {selectedEvent.items && (
                <div>
                  <label className="text-sm text-gray-500">Items</label>
                  <p className="font-medium">{selectedEvent.items} items</p>
                </div>
              )}

              <div>
                <label className="text-sm text-gray-500">Priority</label>
                <span className={`inline-block px-2 py-1 rounded text-xs font-medium capitalize ${
                  selectedEvent.priority === 'high' ? 'bg-red-100 text-red-700' :
                  selectedEvent.priority === 'medium' ? 'bg-amber-100 text-amber-700' :
                  'bg-green-100 text-green-700'
                }`}>
                  {selectedEvent.priority}
                </span>
              </div>
            </div>

            {selectedEvent.description && <p className="mt-3 text-sm text-gray-700">{selectedEvent.description}</p>}
            <div className="flex gap-3 mt-3">
              {selectedEvent.poId ? (
                <Link
                  href={`/procurement/purchase-orders/view/${selectedEvent.poId}`}
                  className={buttonVariants()}
                >
                  <Eye />
                  Open Purchase Order
                </Link>
              ) : (
                <>
                  <Button
                    onClick={() => setEditing(true)}
                  >
                    <Edit />
                    Edit Event
                  </Button>
                  {selectedEvent.status !== 'completed' && (
                    <Button
                      variant="outline"
                      onClick={completeSelected}
                    >
                      <CheckCircle />
                      Mark Completed
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    onClick={deleteSelected}
                    className="text-red-700"
                  >
                    <Trash2 />
                    Delete
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : (
          <EventForm
            initial={editing ? selectedEvent : undefined}
            onCancel={closeModal}
            onSaved={async () => {
              closeModal()
              await loadEvents()
            }}
          />
        )}
      </div>
    </div>
  )

  return (
    <div className="p-3">
      {/* Header */}
      <div className="bg-white rounded-lg p-3 mb-3">
        <div className="flex justify-between items-center mb-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Procurement Calendar</h1>
            <p className="text-gray-600 mt-1">Track deliveries, deadlines, and procurement events</p>
          </div>
          <div className="flex gap-3">
            <div className="relative">
              <Button
                variant="outline"
                onClick={() => setShowSettings((v) => !v)}
              >
                <Settings />
                <span className="text-gray-700">Settings</span>
              </Button>
              {showSettings && (
                <div className="absolute right-0 z-20 mt-2 w-72 rounded-lg border bg-white p-3 shadow-xl">
                  <label className="flex items-start gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={showPoDeliveries}
                      onChange={(e) => {
                        setShowPoDeliveries(e.target.checked)
                        window.localStorage.setItem('procurement-calendar-po-deliveries', e.target.checked ? 'on' : 'off')
                      }}
                      className="mt-0.5"
                    />
                    Show expected deliveries of open purchase orders
                  </label>
                </div>
              )}
            </div>
            <Button variant="outline" onClick={downloadEvents}>
              <Download />
              <span className="text-gray-700">Download</span>
            </Button>
            <Button
              onClick={() => {
                setSelectedEvent(null)
                setEditing(false)
                setShowEventModal(true)
              }}
            >
              <Plus />
              Add Event
            </Button>
          </div>
        </div>

        {/* View Mode and Filters */}
        <div className="flex justify-between items-center">
          <div className="flex gap-2">
            {(['month', 'week', 'day', 'list'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-4 py-2 rounded-lg capitalize ${
                  viewMode === mode
                    ? 'bg-blue-100 text-blue-700 font-medium'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {mode === 'list' ? <List className="h-4 w-4" /> : mode}
              </button>
            ))}
          </div>

          <div className="flex gap-3">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Events</option>
              <option value="delivery">Deliveries</option>
              <option value="rfq">RFQ Deadlines</option>
              <option value="contract">Contracts</option>
              <option value="meeting">Meetings</option>
              <option value="inspection">Inspections</option>
              <option value="payment">Payments</option>
            </select>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search events..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
        {/* Calendar View */}
        <div className="lg:col-span-3">
          <div className="bg-white rounded-lg">
            {/* Calendar Header */}
            <div className="p-3 border-b flex justify-between items-center">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigateMonth('prev')}
              >
                <ChevronLeft />
              </Button>
              <h2 className="text-base font-semibold">{monthYear}</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigateMonth('next')}
              >
                <ChevronRight />
              </Button>
            </div>

            {(viewMode === 'day' || viewMode === 'list') && (
              <div className="p-3 space-y-2">
                {listedEvents.length === 0 && <p className="text-sm text-gray-500">No events in this period.</p>}
                {listedEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => {
                      setSelectedEvent(event)
                      setShowEventModal(true)
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-gray-200 p-3 text-left hover:bg-gray-50"
                  >
                    <span>
                      <span className="block text-sm font-medium text-gray-900">{event.title}</span>
                      {event.vendor && <span className="block text-xs text-gray-600">{event.vendor}</span>}
                    </span>
                    <span className="text-xs text-gray-600">{dayLabel(event.date)} {event.time}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Calendar Grid */}
            <div className={`p-3 ${viewMode === 'day' || viewMode === 'list' ? 'hidden' : ''}`}>
              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 mb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <div key={day} className="text-center text-sm font-medium text-gray-600 py-2">
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Days */}
              <div className="grid grid-cols-7 gap-1">
                {days.map((day, idx) => {
                  const dayEvents = getEventsForDate(day.fullDate)
                  const isToday =
                    day.fullDate.toDateString() === new Date().toDateString() &&
                    day.isCurrentMonth

                  return (
                    <div
                      key={idx}
                      onClick={() => setSelectedDate(day.fullDate)}
                      className={`min-h-[100px] p-2 border rounded-lg cursor-pointer transition-colors ${
                        day.isCurrentMonth
                          ? 'bg-white hover:bg-gray-50'
                          : 'bg-gray-50 text-gray-700'
                      } ${isToday ? 'ring-2 ring-blue-500' : ''} ${
                        selectedDate?.toDateString() === day.fullDate.toDateString()
                          ? 'bg-blue-50'
                          : ''
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className={`text-sm font-medium ${isToday ? 'text-blue-600' : ''}`}>
                          {day.date}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="bg-blue-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 2).map((event, eventIdx) => (
                          <div
                            key={eventIdx}
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedEvent(event)
                              setShowEventModal(true)
                            }}
                            className={`text-xs p-1 rounded truncate border ${
                              eventTypes[event.type as keyof typeof eventTypes].color
                            }`}
                          >
                            {event.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <div className="text-xs text-gray-500">
                            +{dayEvents.length - 2} more
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-2">
          {/* Today's Events */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
              Today's Schedule
            </h3>
            <div className="space-y-2">
              {getEventsForDate(new Date()).length > 0 ? (
                getEventsForDate(new Date()).map((event) => (
                  <div
                    key={event.id}
                    onClick={() => {
                      setSelectedEvent(event)
                      setShowEventModal(true)
                    }}
                    className="p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100"
                  >
                    <div className="flex items-start justify-between mb-1">
                      <span className="font-medium text-sm">{event.title}</span>
                      <span className="text-xs text-gray-500">{event.time}</span>
                    </div>
                    {event.vendor && (
                      <div className="text-xs text-gray-600">{event.vendor}</div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-gray-500 text-sm">No events scheduled for today</p>
              )}
            </div>
          </div>

          {/* Upcoming Events */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
              Upcoming Events
            </h3>
            <div className="space-y-2">
              {upcomingEvents.map((event) => (
                <div
                  key={event.id}
                  onClick={() => {
                    setSelectedEvent(event)
                    setShowEventModal(true)
                  }}
                  className="flex items-start gap-3 cursor-pointer hover:bg-gray-50 p-2 rounded"
                >
                  <div className={`p-2 rounded-lg ${
                    eventTypes[event.type as keyof typeof eventTypes].color
                  }`}>
                    {React.createElement(eventTypes[event.type as keyof typeof eventTypes].icon, {
                      className: 'h-4 w-4'
                    })}
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-sm">{event.title}</div>
                    <div className="text-xs text-gray-600 mt-1">
                      {event.date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} at {event.time}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Event Legend */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="text-sm font-semibold mb-2">Event Types</h3>
            <div className="space-y-2">
              {Object.entries(eventTypes).map(([type, config]) => (
                <div key={type} className="flex items-center gap-3">
                  <div className={`p-1.5 rounded ${config.color}`}>
                    {React.createElement(config.icon, { className: 'h-3 w-3' })}
                  </div>
                  <span className="text-sm capitalize">{type}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Event Modal */}
      {showEventModal && <EventModal />}
    </div>
  )
}