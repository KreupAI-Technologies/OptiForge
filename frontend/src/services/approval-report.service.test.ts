import { approvalLabel, hoursText, rateText, rateTone } from './approval-report.service'

describe('approval report text', () => {
  it('names approval types and roles in plain words', () => {
    expect(approvalLabel('client_drawing')).toBe('Client drawing')
    expect(approvalLabel('purchase-requisition')).toBe('Purchase requisition')
    expect(approvalLabel('boq')).toBe('BOQ')
    expect(approvalLabel('qc_inspector')).toBe('QC inspector')
    expect(approvalLabel(null)).toBe('–')
  })

  it('shows a dash, not a figure, when there is nothing to measure', () => {
    expect([hoursText(null), rateText(null)]).toEqual(['–', '–'])
    expect([hoursText(0), rateText(0)]).toEqual(['0h', '0%'])
    expect([null, 100, 92, 50].map(rateTone)).toEqual(['gray', 'green', 'yellow', 'red'])
  })
})
