'use client'

import { useEffect, useState } from 'react'
import { inventoryService } from '@/services/InventoryService'
import { projectManagementService } from '@/services/ProjectManagementService'
import { commonMastersService } from '@/services/common-masters.service'
import { procurementPagesService } from '@/services/procurement-pages.service'

/**
 * <option> lists for master-data pickers, loaded from the API (once per page
 * load per list). Use inside a <select> after its placeholder option, so no
 * picker offers ids that do not exist.
 */

type Row = { value: string; label: string }
type Kind = 'warehouses' | 'projects' | 'purchaseOrders' | 'people' | 'itemCategories' | 'items'
type ValueKey = 'id' | 'code' | 'name'

const cache = new Map<Kind, Promise<any[]>>()

function loadList(kind: Kind): Promise<any[]> {
  let p = cache.get(kind)
  if (!p) {
    p = (kind === 'warehouses'
      ? inventoryService.getWarehouses()
      : kind === 'projects'
        ? projectManagementService.getProjects()
        : kind === 'people'
        ? projectManagementService.getResourcePeople()
        : kind === 'itemCategories'
        ? commonMastersService.getAllItemCategories()
        : kind === 'items'
        ? commonMastersService.getItems()
        : procurementPagesService.getPurchaseOrders()
    ).catch((e) => {
      cache.delete(kind)
      throw e
    })
    cache.set(kind, p)
  }
  return p
}

function useOptions(kind: Kind, map: (r: any) => Row | null) {
  const [rows, setRows] = useState<Row[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let cancelled = false
    loadList(kind)
      .then((list) => {
        if (cancelled) return
        const out: Row[] = []
        for (const r of Array.isArray(list) ? list : []) {
          const row = map(r)
          if (row && row.value) out.push(row)
        }
        setRows(out)
      })
      .catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])
  return { rows, failed }
}

function Options({ rows, failed, what }: { rows: Row[]; failed: boolean; what: string }) {
  if (failed) return <option value="" disabled>Could not load {what}</option>
  return (
    <>
      {rows.map((r) => (
        <option key={r.value} value={r.value}>{r.label}</option>
      ))}
    </>
  )
}

/** Warehouses from the warehouse master. valueKey picks what the option submits (default: id). */
export function WarehouseOptions({ valueKey = 'id' }: { valueKey?: ValueKey }) {
  const { rows, failed } = useOptions('warehouses', (w) => {
    const code = w.warehouseCode ?? w.code ?? ''
    const name = w.warehouseName ?? w.name ?? code
    const value = valueKey === 'code' ? code : valueKey === 'name' ? name : w.id
    return { value, label: code && name !== code ? `${name} (${code})` : name }
  })
  return <Options rows={rows} failed={failed} what="warehouses" />
}

/** Projects. valueKey: id (default), code (project number) or name. */
export function ProjectOptions({ valueKey = 'id' }: { valueKey?: ValueKey }) {
  const { rows, failed } = useOptions('projects', (p) => {
    const code = p.projectCode ?? p.projectNumber ?? p.code ?? ''
    const name = p.name ?? p.projectName ?? code
    const value = valueKey === 'code' ? code || p.id : valueKey === 'name' ? name : p.id
    return { value, label: code ? `${code} - ${name}` : name }
  })
  return <Options rows={rows} failed={failed} what="projects" />
}

/** Purchase orders (value = PO number unless valueKey is id). */
export function PurchaseOrderOptions({ valueKey = 'code' }: { valueKey?: ValueKey }) {
  const { rows, failed } = useOptions('purchaseOrders', (po) => {
    const number = po.poNumber ?? po.orderNumber ?? ''
    const vendor = po.vendorName ?? po.supplierName ?? ''
    const value = valueKey === 'id' ? po.id : number
    return number ? { value, label: vendor ? `${number} - ${vendor}` : number } : null
  })
  return <Options rows={rows} failed={failed} what="purchase orders" />
}

/** Active users who can be put on a project (value = user id). */
export function PeopleOptions() {
  const { rows, failed } = useOptions('people', (p) => ({
    value: p.id,
    label: p.designation ? `${p.name} - ${p.designation}` : p.name,
  }))
  return <Options rows={rows} failed={failed} what="people" />
}

/** Item categories of the item master (value = id). */
export function ItemCategoryOptions() {
  const { rows, failed } = useOptions('itemCategories', (c) => ({ value: c.id, label: c.name }))
  return <Options rows={rows} failed={failed} what="item categories" />
}

/** Items from the item master, by id. */
export function ItemOptions() {
  const { rows, failed } = useOptions('items', (i) => ({
    value: i.id,
    label: i.code ? `${i.name ?? i.code} (${i.code})` : i.name ?? '',
  }))
  return <Options rows={rows} failed={failed} what="items" />
}
