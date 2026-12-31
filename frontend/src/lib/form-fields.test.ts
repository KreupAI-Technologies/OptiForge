import type { PurchaseOrder } from '@/services/purchase-order.service';
import { formFromPO, poFieldsFromForm, type POFormExtras } from './po-form';
import { formFromProject, projectFieldsFromForm } from './project-form';

jest.mock('@/lib/api-client', () => ({ __esModule: true, default: {} }));

const address = { street: '12 Mill Road', city: 'Coimbatore', state: 'TN', pincode: '641001' };
const poForm: POFormExtras = {
  vendorGST: '33ABCDE1234F1Z5', vendorPAN: 'ABCDE1234F', vendorContact: 'Ravi', vendorEmail: 'r@example.com', vendorPhone: '98',
  poDate: '2026-12-31', incoterms: 'FOB', freightTerms: 'Paid', buyerName: 'Asha', requisitionRef: 'PR-1', rfqRef: 'RFQ-1',
  vendorAddress: address, billingAddress: address, deliveryAddress: { ...address, street: 'Gate 2' },
  lineItems: [{ itemCode: 'RM-1', description: 'Sheet', hsn: '7219' }],
  deliverySchedule: [{ id: '1', deliveryDate: '2027-01-10', quantity: '5', location: 'Main' }, { id: '2', deliveryDate: '', quantity: '', location: '' }],
  qualitySpecs: [{ id: '1', parameter: 'Thickness', specification: '1.2', testMethod: '', acceptanceCriteria: '' }],
  discountType: 'amount', discountValue: '250', notes: 'n', termsConditions: 't',
  insuranceRequired: true, insuranceDetails: 'Transit', packagingRequirements: 'Crate', approvalRequired: true, approver: 'Meera',
};

describe('purchase order form', () => {
  const saved = poFieldsFromForm(poForm);

  it('opens an edit with what was typed', () => {
    const back = formFromPO({
      ...saved, discountAmount: 250, discountPercentage: 0, packingInstructions: 'Crate', prReference: 'PR-1', rfqReference: 'RFQ-1',
    } as unknown as PurchaseOrder);
    for (const key of ['vendorGST', 'incoterms', 'freightTerms', 'billingAddress', 'deliveryAddress', 'insuranceDetails', 'approver', 'packagingRequirements', 'rfqRef', 'discountValue', 'discountType'] as const)
      expect([key, back[key]]).toEqual([key, poForm[key]]);
    expect(back.deliverySchedule).toHaveLength(1);
  });

  it('shows an address another screen changed since', () => {
    const back = formFromPO({ ...saved, deliveryAddress: 'New warehouse' } as unknown as PurchaseOrder);
    expect(back.deliveryAddress?.street).toBe('New warehouse');
  });
});

describe('project form', () => {
  it('sends named rows only, and shows them again', () => {
    const out = projectFieldsFromForm({
      description: 'd', currency: '', priority: 'P2', scope: 's', specialRequirements: '', safetyRequirements: 'Helmets',
      teamMembers: [{ id: '1', role: 'Lead', name: ' Asha ', allocation: 140 }, { id: '2', role: 'Helper', name: '', allocation: 10 }],
      deliverables: [{ id: '1', name: 'Drawings', type: 'Document', plannedDate: '' }],
    });
    expect(out).toMatchObject({ priority: 'high', team: [{ role: 'Lead', name: 'Asha', allocation: 100 }], deliverables: [{ name: 'Drawings', plannedDate: undefined }] });
    expect(out.deliverables[0]).not.toHaveProperty('id');
    const back = formFromProject({ priority: 'high', metadata: { team: out.team, scope: 's', safetyRequirements: 'Helmets' } }, []);
    expect(back).toMatchObject({ scope: 's', safetyRequirements: 'Helmets' });
    expect(back.teamMembers?.[0]).toMatchObject({ name: 'Asha', role: 'Lead', allocation: 100 });
  });
});
