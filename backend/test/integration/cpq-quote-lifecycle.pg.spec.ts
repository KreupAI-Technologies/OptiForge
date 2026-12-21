import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { OrderService } from '../../src/modules/sales/services/order.service';
import {
  Quote,
  QuoteItem,
  QuoteStatus,
  QuoteTemplate,
  QuoteVersion,
} from '../../src/modules/cpq/entities/quote.entity';
import { CPQSettings } from '../../src/modules/cpq/entities/cpq-settings.entity';
import { QuoteService } from '../../src/modules/cpq/services/quote.service';
import { CPQApprovalItem } from '../../src/modules/cpq/entities/cpq-approval-item.entity';
import { CPQApprovalItemService } from '../../src/modules/cpq/services/cpq-approval-item.service';
import { ProposalContractService } from '../../src/modules/cpq/services/proposal-contract.service';
import { ProductConfigurationService } from '../../src/modules/cpq/services/product-configuration.service';
import {
  BundleItem,
  CompatibilityRule,
  ConfigurationRule,
  CPQProduct,
  ProductBundle,
  ProductConfiguration,
  ProductOption,
} from '../../src/modules/cpq/entities/product-configuration.entity';
import { CPQPricingVersion } from '../../src/modules/cpq/entities/cpq-advanced.entity';
import { CPQPricingVersionService } from '../../src/modules/cpq/services/cpq-advanced.service';
import {
  CPQDocumentTemplate,
  CPQGeneratedDocument,
} from '../../src/modules/cpq/entities/cpq-document.entity';
import { CPQDocumentService } from '../../src/modules/cpq/services/cpq-document.service';
import { CPQIntegration } from '../../src/modules/cpq/entities/cpq-settings.entity';
import { CPQIntegrationSyncLog } from '../../src/modules/cpq/entities/cpq-orphans.entity';
import {
  CPQSettingsService,
  redactIntegration,
} from '../../src/modules/cpq/services/cpq-settings.service';
import { CPQAnalyticsDashboardsService } from '../../src/modules/cpq/services/cpq-analytics-dashboards.service';
import {
  ContentLibraryItem,
  Contract,
  ContractClause,
  ContractStatus,
  ContractTemplate,
  Proposal,
  ProposalStatus,
  ProposalTemplate,
} from '../../src/modules/cpq/entities/proposal-contract.entity';

/**
 * GAP-23 CPQ: a quote goes draft -> approval (when the company's thresholds
 * ask for it, approved by someone else) -> sent -> accepted -> a draft sales
 * order through the Sales order service; every step is guarded on status.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'cpq_quote_lifecycle_it';
const A = '00000000-0000-4000-8000-0000000000c1';
const CUSTOMER = '11111111-1111-4111-8111-1111111111c1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const rep = <T>(fn: () => Promise<T>) => as('rep', fn);
const manager = <T>(fn: () => Promise<T>) => as('manager', fn);

describePg('CPQ quote lifecycle', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let quotes: QuoteService;
  let docs: ProposalContractService;
  let inbox: CPQApprovalItemService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const draft = (discount = 0) =>
    rep(() =>
      quotes.create(
        A,
        {
          customerId: CUSTOMER,
          customerName: 'Harbour Grill',
          name: 'Line 1',
          taxPercentage: 10,
          currency: 'INR',
        },
        [
          {
            sku: 'RNG-6',
            name: 'Six-burner range',
            quantity: 2,
            listPrice: 1000,
            costPrice: 600,
            discountPercentage: discount,
          },
          { sku: 'HOOD', name: 'Exhaust hood', quantity: 1, listPrice: 500, costPrice: 300 },
        ],
      ),
    );

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [
      A,
      A,
    ]);

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const orders = new OrderService(prisma, { emit: async () => undefined } as any, undefined, ds);
    quotes = new QuoteService(
      ds.getRepository(Quote),
      ds.getRepository(QuoteItem),
      ds.getRepository(QuoteTemplate),
      ds.getRepository(QuoteVersion),
      ds.getRepository(CPQSettings),
      orders,
      ds.getRepository(CPQApprovalItem),
    );
    docs = new ProposalContractService(
      ds.getRepository(Proposal),
      ds.getRepository(ProposalTemplate),
      ds.getRepository(ContentLibraryItem),
      ds.getRepository(Contract),
      ds.getRepository(ContractTemplate),
      ds.getRepository(ContractClause),
      ds.getRepository(CPQSettings),
      ds.getRepository(CPQApprovalItem),
    );
    inbox = new CPQApprovalItemService(ds.getRepository(CPQApprovalItem), quotes, docs);
    await ds.getRepository(CPQSettings).save({
      companyId: A,
      requireDiscountApproval: true,
      discountApprovalThreshold: 10,
    } as Partial<CPQSettings>);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('prices the lines and records the creator', async () => {
    const q = await draft();
    expect(q.quoteNumber).toMatch(/^QT-\d{4}-\d{5}$/);
    expect(q).toMatchObject({ status: QuoteStatus.DRAFT, createdBy: 'rep' });
    expect(Number(q.subtotal)).toBe(2500);
    expect(Number(q.taxAmount)).toBe(250);
    expect(Number(q.totalAmount)).toBe(2750);
    expect(Number(q.marginAmount)).toBe(1000);
  });

  it('sends a draft under the threshold, then accept converts it into one sales order', async () => {
    const q = await draft(5);
    const sent = await rep(() => quotes.sendToCustomer(A, q.id));
    expect(sent).toMatchObject({ status: QuoteStatus.SENT, sentBy: 'rep' });
    expect(sent.expirationDate).toBeTruthy();
    await expect(rep(() => quotes.update(A, q.id, { notes: 'late edit' }))).rejects.toThrow(
      /only drafts/,
    );
    await expect(rep(() => quotes.recordCustomerResponse(A, q.id, false))).rejects.toThrow(/why/);
    await rep(() => quotes.recordCustomerResponse(A, q.id, true, 'PO 4471'));

    const [first, second] = await Promise.allSettled([
      rep(() => quotes.convertToOrder(A, q.id)),
      rep(() => quotes.convertToOrder(A, q.id)),
    ]);
    const ok = [first, second].filter((r) => r.status === 'fulfilled');
    expect(ok).toHaveLength(1);
    const res = (
      ok[0] as PromiseFulfilledResult<{ quote: Quote; orderId: string; orderNumber: string }>
    ).value;
    expect(res.quote).toMatchObject({
      status: QuoteStatus.CONVERTED,
      convertedOrderId: res.orderId,
    });
    const order = await rep(() =>
      prisma.salesOrder.findUnique({ where: { id: res.orderId }, include: { items: true } as any }),
    );
    expect(order).toMatchObject({ customerId: CUSTOMER, customerName: 'Harbour Grill' });
    expect((order as any).items).toHaveLength(2);
  });

  it('over the discount threshold it needs approval by someone else', async () => {
    const q = await draft(15);
    await expect(rep(() => quotes.sendToCustomer(A, q.id))).rejects.toThrow(/needs approval/);
    await rep(() => quotes.submitForApproval(A, q.id));
    await expect(rep(() => quotes.approve(A, q.id))).rejects.toThrow();
    await expect(manager(() => quotes.reject(A, q.id, ''))).rejects.toThrow(/reason/);
    const approved = await manager(() => quotes.approve(A, q.id, 'ok for key account'));
    expect(approved).toMatchObject({ status: QuoteStatus.APPROVED, approvedBy: 'manager' });
    await expect(manager(() => quotes.approve(A, q.id))).rejects.toThrow(/cannot approve/);
    expect(await rep(() => quotes.sendToCustomer(A, q.id))).toMatchObject({
      status: QuoteStatus.SENT,
    });
  });

  it('copies, versions and cancels; only drafts are deleted', async () => {
    const q = await draft();
    const copy = await rep(() => quotes.duplicate(A, q.id));
    expect(copy.id).not.toBe(q.id);
    expect(copy.status).toBe(QuoteStatus.DRAFT);
    expect(Number(copy.totalAmount)).toBe(Number(q.totalAmount));

    await rep(() => quotes.sendToCustomer(A, q.id));
    const v2 = await rep(() => quotes.createVersion(A, q.id, 'price change'));
    expect(v2).toMatchObject({ version: 2, parentQuoteId: q.id, status: QuoteStatus.DRAFT });
    expect(v2.sentAt).toBeNull();
    expect(await rep(() => quotes.findVersions(A, q.id))).toHaveLength(1);

    await expect(rep(() => quotes.delete(A, q.id))).rejects.toThrow(/Only draft/);
    await expect(rep(() => quotes.cancel(A, copy.id, ''))).rejects.toThrow(/reason/);
    expect(await rep(() => quotes.cancel(A, copy.id, 'customer went elsewhere'))).toMatchObject({
      status: QuoteStatus.CANCELLED,
    });
    await rep(() => quotes.delete(A, v2.id));
    await expect(rep(() => quotes.findOne(A, v2.id))).rejects.toThrow(/not found/);
  });

  it('the approval inbox decides the quote it was opened for', async () => {
    const q = await draft(25);
    await rep(() => quotes.submitForApproval(A, q.id));
    const [item] = await manager(() => inbox.findAll(A, { status: 'pending' }));
    expect(item).toMatchObject({
      category: 'discount',
      reference: q.quoteNumber,
      requestedBy: 'rep',
      priority: 'high',
    });
    await expect(rep(() => inbox.decide(A, item.id, 'approved'))).rejects.toThrow();
    await expect(manager(() => inbox.decide(A, item.id, 'rejected'))).rejects.toThrow(/reason/);
    const decided = await manager(() => inbox.decide(A, item.id, 'rejected', 'margin too thin'));
    expect(decided.status).toBe('rejected');
    expect(await rep(() => quotes.findOne(A, q.id))).toMatchObject({
      status: QuoteStatus.REJECTED,
      approvalNotes: 'margin too thin',
    });
    await expect(manager(() => inbox.decide(A, item.id, 'approved'))).rejects.toThrow(
      /already rejected/,
    );

    // Approving on the quote itself closes its inbox item.
    const q2 = await draft(12);
    await rep(() => quotes.submitForApproval(A, q2.id));
    await manager(() => quotes.approve(A, q2.id));
    const items = await manager(() => inbox.findAll(A, {}));
    expect(items.find((i) => i.reference === q2.quoteNumber)?.status).toBe('approved');
  });

  it('quote dashboards honour the time window and rank quote owners', async () => {
    const dashboards = new CPQAnalyticsDashboardsService(ds.getRepository(Quote));
    const q = await draft(0);
    await rep(() => quotes.sendToCustomer(A, q.id));
    await ds
      .getRepository(Quote)
      .update({ id: q.id }, { createdAt: new Date(Date.now() - 400 * 86_400_000) } as never);
    const all = await manager(() => dashboards.getQuotesDashboard(A));
    const recent = await manager(() => dashboards.getQuotesDashboard(A, 'last-year'));
    expect(all.metrics.totalQuotes).toBe(recent.metrics.totalQuotes + 1);
    expect(all.topPerformers.find((r) => r.name === 'rep')?.quotes).toBeGreaterThan(0);
    expect(all.turnaroundTime.reduce((n, b) => n + b.count, 0)).toBeGreaterThan(0);
  });

  it('configurations are priced from the option catalogue and bundles stay in their company', async () => {
    const catalog = new ProductConfigurationService(
      ds.getRepository(CPQProduct),
      ds.getRepository(ProductOption),
      ds.getRepository(ProductBundle),
      ds.getRepository(BundleItem),
      ds.getRepository(ConfigurationRule),
      ds.getRepository(CompatibilityRule),
      ds.getRepository(ProductConfiguration),
    );
    const product = await rep(() =>
      catalog.createProduct(A, {
        sku: 'KIT-1',
        name: 'Kitchen line',
        category: 'Kitchens',
        basePrice: 1000,
        currency: 'INR',
        isConfigurable: true,
      } as Partial<CPQProduct>),
    );
    const opt = (o: Partial<ProductOption>) =>
      rep(() => catalog.createOption(A, product.id, { isActive: true, sortOrder: 0, ...o }));
    const steel = await opt({
      optionGroupName: 'Finish',
      optionName: 'Steel',
      selectionType: 'single',
      isRequired: true,
      priceAdjustment: 200,
      priceAdjustmentType: 'fixed',
    });
    const warranty = await opt({
      optionGroupName: 'Extras',
      optionName: 'Warranty',
      selectionType: 'multiple',
      priceAdjustment: 10,
      priceAdjustmentType: 'percentage',
    });
    const shelves = await opt({
      optionGroupName: 'Shelves',
      optionName: 'Shelf',
      selectionType: 'number',
      priceAdjustment: 50,
      priceAdjustmentType: 'fixed',
    });

    const sel = (id: string, value: unknown = true) => ({
      optionId: id,
      optionName: 'x',
      value,
      priceAdjustment: 999_999,
    });
    const config = await rep(() =>
      catalog.createConfiguration(A, {
        productId: product.id,
        selectedOptions: [sel(warranty.id), sel(shelves.id, 3)],
        totalPrice: 1,
      } as never),
    );
    expect(config).toMatchObject({ status: 'draft', createdBy: 'rep' });
    const missing = await rep(() => catalog.validateConfiguration(A, config.id));
    expect(missing.isValid).toBe(false);
    expect(missing.errors.map((e) => e.field)).toContain('Finish');

    await rep(() =>
      catalog.updateConfiguration(A, config.id, {
        selectedOptions: [sel(steel.id), sel(warranty.id), sel(shelves.id, 3)],
      }),
    );
    expect((await rep(() => catalog.validateConfiguration(A, config.id))).isValid).toBe(true);
    const priced = await rep(() => catalog.calculateConfigurationPrice(A, config.id));
    expect(Number(priced.totalPrice)).toBe(1000 + 200 + 100 + 150);

    const bundle = await rep(() =>
      catalog.createBundle(A, { bundleCode: 'B-1', name: 'Starter' } as Partial<ProductBundle>, [
        { productId: product.id, quantity: 2 },
      ]),
    );
    const OTHER = '00000000-0000-4000-8000-0000000000c2';
    await expect(catalog.updateBundleItems(OTHER, bundle.id, [])).rejects.toThrow(/not found/);
    expect(await rep(() => catalog.findBundleItems(A, bundle.id))).toHaveLength(1);
  });

  it('a legal review is a recorded sign-off that does not move its contract', async () => {
    const c = await rep(() =>
      docs.createContract(A, {
        name: 'NDA',
        customerId: CUSTOMER,
        customerName: 'Harbour Grill',
        totalValue: 0,
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-12-31'),
      } as Partial<Contract>),
    );
    const item = await rep(() =>
      inbox.create(A, {
        category: 'legal',
        reference: c.contractNumber,
        requestedBy: 'someone-else',
        status: 'approved',
        payload: { recordId: c.id, recordType: 'contract', reviewType: 'nda' },
      } as never),
    );
    expect(item).toMatchObject({ status: 'pending', requestedBy: 'rep' });
    await expect(rep(() => inbox.decide(A, item.id, 'approved'))).rejects.toThrow();
    expect((await manager(() => inbox.decide(A, item.id, 'approved', 'fine'))).status).toBe(
      'approved',
    );
    expect((await rep(() => docs.findContractById(A, c.id))).status).toBe(ContractStatus.DRAFT);
  });

  it('contract: approval, signatures by each signatory, activation, renewal', async () => {
    const c = await rep(() =>
      docs.createContract(A, {
        name: 'Annual maintenance',
        customerId: CUSTOMER,
        customerName: 'Harbour Grill',
        totalValue: 120000,
        startDate: new Date('2026-01-01'),
        endDate: new Date('2026-12-31'),
        signatories: [
          {
            name: 'Asha',
            email: 'asha@harbour.test',
            title: 'CEO',
            organization: 'Harbour Grill',
            signatureStatus: 'pending',
          },
          {
            name: 'Ravi',
            email: 'ravi@b3.test',
            title: 'Director',
            organization: 'B3',
            signatureStatus: 'pending',
          },
        ],
      } as Partial<Contract>),
    );
    expect(c).toMatchObject({ status: ContractStatus.DRAFT, createdBy: 'rep' });
    await expect(rep(() => docs.sendContractForSignature(A, c.id))).rejects.toThrow(/approval/);
    await rep(() => docs.submitContractForApproval(A, c.id));
    const [item] = (await manager(() => inbox.findAll(A, { category: 'contract' }))).filter(
      (i) => i.reference === c.contractNumber,
    );
    await manager(() => inbox.decide(A, item.id, 'approved', 'standard terms'));
    expect(await rep(() => docs.findContractById(A, c.id))).toMatchObject({
      status: ContractStatus.APPROVED,
      approvedBy: 'manager',
    });
    await rep(() => docs.sendContractForSignature(A, c.id));
    await expect(rep(() => docs.recordSignature(A, c.id, 'nobody@x.test', 'sig'))).rejects.toThrow(
      /not a signatory/,
    );
    expect(
      (await rep(() => docs.recordSignature(A, c.id, 'asha@harbour.test', 'Asha'))).status,
    ).toBe(ContractStatus.PARTIALLY_SIGNED);
    await expect(
      rep(() => docs.recordSignature(A, c.id, 'asha@harbour.test', 'Asha')),
    ).rejects.toThrow(/already signed/);
    expect((await rep(() => docs.recordSignature(A, c.id, 'ravi@b3.test', 'Ravi'))).status).toBe(
      ContractStatus.FULLY_SIGNED,
    );
    expect((await rep(() => docs.activateContract(A, c.id))).status).toBe(ContractStatus.ACTIVE);
    await expect(rep(() => docs.renewContract(A, c.id, new Date('2026-06-01')))).rejects.toThrow(
      /after/,
    );
    const renewal = await rep(() => docs.renewContract(A, c.id, new Date('2027-12-31')));
    expect(renewal).toMatchObject({
      status: ContractStatus.DRAFT,
      contractType: 'renewal',
      parentContractId: c.id,
      version: 2,
    });
    expect(renewal.signatories.every((s) => s.signatureStatus === 'pending')).toBe(true);
    expect((await rep(() => docs.findContractById(A, c.id))).status).toBe(ContractStatus.RENEWED);
  });

  it('proposal: review, send, view and accept', async () => {
    const p = await rep(() =>
      docs.createProposal(A, {
        name: 'Kitchen fit-out',
        customerId: CUSTOMER,
        customerName: 'Harbour Grill',
        totalValue: 50000,
      } as Partial<Proposal>),
    );
    await rep(() => docs.submitProposalForApproval(A, p.id));
    await expect(rep(() => docs.approveProposal(A, p.id))).rejects.toThrow();
    await manager(() => docs.returnProposal(A, p.id, 'add warranty section'));
    await rep(() => docs.submitProposalForApproval(A, p.id));
    await manager(() => docs.approveProposal(A, p.id));
    expect((await rep(() => docs.sendProposal(A, p.id))).status).toBe(ProposalStatus.SENT);
    await rep(() => docs.recordProposalView(A, p.id));
    const accepted = await rep(() => docs.recordProposalResponse(A, p.id, true));
    expect(accepted).toMatchObject({
      status: ProposalStatus.ACCEPTED,
      viewCount: 1,
      approvedBy: 'manager',
    });
  });

  it('pricing versions: activation by someone else supersedes the live one; the live one is not archived', async () => {
    const versions = new CPQPricingVersionService(ds.getRepository(CPQPricingVersion));
    const v1 = await rep(() =>
      versions.create(A, {
        version: 'PB-1',
        name: 'Base',
        status: 'active',
      } as Partial<CPQPricingVersion>),
    );
    expect(v1).toMatchObject({ status: 'draft', createdBy: 'rep' });
    await expect(rep(() => versions.activate(A, v1.id))).rejects.toThrow(/approve/);
    expect((await manager(() => versions.activate(A, v1.id))).status).toBe('active');
    const v2 = await rep(() =>
      versions.create(A, { version: 'PB-2', name: 'Spring' } as Partial<CPQPricingVersion>),
    );
    await manager(() => versions.activate(A, v2.id));
    expect((await rep(() => versions.findOne(A, v1.id))).status).toBe('superseded');
    await expect(rep(() => versions.archive(A, v2.id))).rejects.toThrow(/active version/);
    expect((await rep(() => versions.archive(A, v1.id))).status).toBe('archived');
  });

  it('document templates in use are kept; generated documents record the actor and are sent once', async () => {
    const documents = new CPQDocumentService(
      ds.getRepository(CPQDocumentTemplate),
      ds.getRepository(CPQGeneratedDocument),
    );
    const t = await rep(() =>
      documents.createTemplate(A, {
        name: 'Cover',
        documentType: 'quote',
        content: 'Dear {{customerName}}',
      }),
    );
    const edited = await rep(() =>
      documents.updateTemplate(A, t.id, {
        name: 'Cover letter',
        companyId: 'other',
      } as Partial<CPQDocumentTemplate>),
    );
    expect(edited).toMatchObject({ name: 'Cover letter', companyId: A });
    const doc = await rep(() =>
      documents.generate(A, { templateId: t.id, customerName: 'Harbour Grill' }),
    );
    expect(doc).toMatchObject({
      content: 'Dear Harbour Grill',
      generatedBy: 'rep',
      status: 'generated',
    });
    await expect(rep(() => documents.deleteTemplate(A, t.id))).rejects.toThrow(/used by 1/);
    expect((await rep(() => documents.markSent(A, doc.id))).status).toBe('sent');
    await expect(rep(() => documents.markSent(A, doc.id))).rejects.toThrow(/only a generated/);
    const spare = await rep(() =>
      documents.createTemplate(A, { name: 'Spare', documentType: 'quote' }),
    );
    await rep(() => documents.deleteTemplate(A, spare.id));
    expect(await rep(() => documents.findAllTemplates(A))).toHaveLength(1);
  });

  it('integrations keep secrets write-only and log connection tests', async () => {
    const settings = new CPQSettingsService(
      ds.getRepository(CPQSettings),
      ds.getRepository(CPQIntegration),
      ds.getRepository(CPQIntegrationSyncLog),
    );
    const created = await rep(() =>
      settings.createIntegration(A, {
        name: 'Plant ERP',
        integrationType: 'erp',
        provider: 'sap',
        configuration: {
          apiUrl: 'http://10.0.0.5/api',
          apiKey: 'k-1',
          syncSettings: { orders: true },
        },
      }),
    );
    expect(redactIntegration(created)).toMatchObject({ createdBy: 'rep', secretsSet: ['apiKey'] });
    expect(redactIntegration(created).configuration).not.toHaveProperty('apiKey');
    const updated = await rep(() =>
      settings.updateIntegration(A, created.id, {
        configuration: { apiUrl: 'http://10.0.0.6/api', apiKey: '' },
      }),
    );
    expect(updated.configuration).toMatchObject({ apiUrl: 'http://10.0.0.6/api', apiKey: 'k-1' });
    const result = await rep(() => settings.testIntegration(A, created.id));
    expect(result).toMatchObject({
      success: false,
      message: expect.stringMatching(/private address/),
    });
    const logs = await ds
      .getRepository(CPQIntegrationSyncLog)
      .find({ where: { companyId: A, system: 'erp' } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ status: 'error', operation: 'Connection test: Plant ERP' });
  });
});
