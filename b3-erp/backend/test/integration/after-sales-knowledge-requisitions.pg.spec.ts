import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Attachment } from '../../src/modules/attachments/entities/attachment.entity';
import { KnowledgeBase } from '../../src/modules/after-sales-service/entities/knowledge-base.entity';
import { KnowledgeFaq } from '../../src/modules/after-sales-service/entities/knowledge-faq.entity';
import { KnowledgeManual } from '../../src/modules/after-sales-service/entities/knowledge-manual.entity';
import { KnowledgeVote } from '../../src/modules/after-sales-service/entities/knowledge-vote.entity';
import { PartsMovement } from '../../src/modules/after-sales-service/entities/parts-movement.entity';
import { SparePart } from '../../src/modules/after-sales-service/entities/spare-part.entity';
import { TroubleshootingGuide } from '../../src/modules/after-sales-service/entities/troubleshooting-guide.entity';
import { KnowledgeArticleService } from '../../src/modules/after-sales-service/knowledge/knowledge-article.service';
import { KnowledgeFaqService } from '../../src/modules/after-sales-service/knowledge/knowledge-faq.service';
import {
  KnowledgeManualService,
  MANUAL_ATTACHMENT_TYPE,
} from '../../src/modules/after-sales-service/knowledge/knowledge-manual.service';
import { KnowledgeVoteService } from '../../src/modules/after-sales-service/knowledge/knowledge-vote.service';
import { PartsMovementService } from '../../src/modules/after-sales-service/services/parts-movement.service';
import { PartsRequisitionService } from '../../src/modules/after-sales-service/services/parts-requisition.service';
import { TroubleshootingService } from '../../src/modules/after-sales-service/services/troubleshooting.service';

/**
 * After-sales knowledge base authoring (publish, one helpful vote per user,
 * manual files) and the spare-parts requisition workflow (raise → approve →
 * issue from stock, which records the consumption). GAP-23.
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('After-sales knowledge base and requisitions on a real PostgreSQL', () => {
  let ds: DataSource;
  let articles: KnowledgeArticleService;
  let faqs: KnowledgeFaqService;
  let manuals: KnowledgeManualService;
  let guides: TroubleshootingService;
  let votes: KnowledgeVoteService;
  let movements: PartsMovementService;
  let requisitions: PartsRequisitionService;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        KnowledgeBase,
        KnowledgeFaq,
        KnowledgeManual,
        KnowledgeVote,
        TroubleshootingGuide,
        Attachment,
        PartsMovement,
        SparePart,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    articles = new KnowledgeArticleService(ds.getRepository(KnowledgeBase));
    faqs = new KnowledgeFaqService(ds.getRepository(KnowledgeFaq));
    manuals = new KnowledgeManualService(ds.getRepository(KnowledgeManual), ds.getRepository(Attachment));
    guides = new TroubleshootingService(ds.getRepository(TroubleshootingGuide));
    votes = new KnowledgeVoteService(ds.getRepository(KnowledgeVote));
    movements = new PartsMovementService(ds.getRepository(PartsMovement));
    requisitions = new PartsRequisitionService(ds.getRepository(PartsMovement), movements);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('drafts, publishes and withdraws an article', async () => {
    const a = await articles.create({ title: 'Descaling a combi oven', content: 'Step 1 ...' }, 'kb.author');
    expect(a).toMatchObject({ status: 'draft', author: 'kb.author', publishedAt: null });
    expect(await articles.findAll({ status: 'published' })).toHaveLength(0);

    const pub = await articles.publish(a.id);
    expect(pub.status).toBe('published');
    expect(pub.publishedAt).toBeInstanceOf(Date);
    await expect(articles.publish(a.id)).rejects.toBeInstanceOf(BadRequestException);

    expect((await articles.read(a.id)).viewCount).toBe(1);
    await articles.unpublish(a.id);
    await articles.archive(a.id);
    expect(await articles.findAll()).toHaveLength(0);
  });

  it('keeps one helpful vote per user and recounts the item', async () => {
    const faq = await faqs.create({ question: 'How often to clean filters?', answer: 'Weekly.' });
    expect(faq.status).toBe('active');

    await votes.vote('faq', faq.id, { id: 'u1' }, true);
    await votes.vote('faq', faq.id, { id: 'u1' }, true);
    const r = await votes.vote('faq', faq.id, { id: 'u2' }, false);
    expect(r).toMatchObject({ helpful: 1, unhelpful: 1 });

    const changed = await votes.vote('faq', faq.id, { id: 'u2' }, true);
    expect(changed).toMatchObject({ helpful: 2, unhelpful: 0, myVote: true });
    expect(await faqs.findOne(faq.id)).toMatchObject({ helpful: 2, unhelpful: 0 });
    expect(await votes.myVotes('faq', 'u2')).toEqual({ [faq.id]: true });

    await expect(votes.vote('faq', faq.id, undefined, true)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('turns guide votes into a success rate', async () => {
    const g = await guides.create({
      title: 'Dishwasher not draining',
      symptoms: ['Standing water'],
      steps: ['Clean the filter', 'Check the pump'],
    });
    expect(g).toMatchObject({ symptom: 'Standing water', status: 'published', helpful: 0 });
    await votes.vote('guide', g.id, { id: 'u1' }, true);
    await votes.vote('guide', g.id, { id: 'u2' }, true);
    await votes.vote('guide', g.id, { id: 'u3' }, false);
    const after = await guides.refreshSuccessRate(g.id);
    expect(Number(after.successRate)).toBeCloseTo(66.67, 2);
  });

  it('links a manual to its uploaded file and counts downloads', async () => {
    const file = await ds.getRepository(Attachment).save({
      entityType: MANUAL_ATTACHMENT_TYPE,
      entityId: 'pending',
      fileName: 'combi-oven.pdf',
      mimeType: 'application/pdf',
      size: 2 * 1024 * 1024,
      storageKey: 'uploads/x.pdf',
    } as Attachment);
    const m = await manuals.create({ title: 'Combi oven manual', attachmentId: file.id }, 'kb.author');
    expect(m).toMatchObject({ attachmentId: file.id, fileName: 'combi-oven.pdf', format: 'pdf', fileSize: '2.0 MB' });
    expect((await ds.getRepository(Attachment).findOneByOrFail({ id: file.id })).entityId).toBe(m.id);

    expect(await manuals.download(m.id)).toMatchObject({ attachmentId: file.id, downloads: 1 });

    const bare = await manuals.create({ title: 'No file yet' });
    await expect(manuals.download(bare.id)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('raises, approves and issues a requisition from stock, recording the consumption', async () => {
    const parts = ds.getRepository(SparePart);
    const motor = await parts.save({ partNumber: 'MTR-1', name: 'Fan motor', price: 2500, stockLevel: 5 } as any);
    const seal = await parts.save({ partNumber: 'SEAL-2', name: 'Door seal', price: 400, stockLevel: 1 } as any);

    const req = await requisitions.raise(
      {
        items: [
          { partId: motor.id, quantity: 2 },
          { partId: seal.id, quantity: 1 },
        ],
        serviceRequestId: 'SR-42',
        priority: 'high',
      },
      'tech.ravi',
    );
    expect(req).toMatchObject({ status: 'submitted', totalItems: 2, totalValue: 5400, requestedBy: 'tech.ravi' });
    expect(req.requisitionNumber).toMatch(/^SPR-\d{6}-\d{5}$/);

    await expect(requisitions.issue(req.id, 'store')).rejects.toBeInstanceOf(BadRequestException);
    const approved = await requisitions.approve(req.id, 'svc.manager');
    expect(approved.items.every((i: any) => i.approvedQuantity === i.requestedQuantity)).toBe(true);

    const issued = await requisitions.issue(req.id, 'store');
    expect(issued.status).toBe('delivered');
    expect(issued.consumptionId).toMatch(/^SPC-/);
    expect((await parts.findOneByOrFail({ id: motor.id })).stockLevel).toBe(3);
    expect((await parts.findOneByOrFail({ id: seal.id })).stockLevel).toBe(0);

    const [consumption] = await movements.getConsumptions();
    expect(consumption).toMatchObject({ requisitionReference: req.requisitionNumber, workOrderNumber: 'SR-42', totalValue: 5400 });
    expect(consumption.items[0]).toMatchObject({ partNumber: 'MTR-1', stockBefore: 5, stockAfter: 3 });

    // Short stock refuses the issue and changes nothing.
    const again = await requisitions.raise({ items: [{ partId: seal.id, quantity: 1 }] }, 'tech.ravi');
    await requisitions.approve(again.id);
    await expect(requisitions.issue(again.id)).rejects.toThrow(/Not enough stock/);
    expect((await movements.get('requisition', again.id)).status).toBe('approved');

    await expect(requisitions.reject(again.id, 'x', '')).rejects.toBeInstanceOf(BadRequestException);
    expect((await requisitions.reject(again.id, 'mgr', 'Out of stock')).status).toBe('rejected');
  });
});
