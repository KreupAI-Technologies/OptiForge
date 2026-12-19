import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Item } from '../../src/modules/core/entities/item.entity';
import { BOQItem } from '../../src/modules/project/entities/boq-item.entity';
import { BOQ } from '../../src/modules/project/entities/boq.entity';
import {
  DiscrepancyLog,
  DiscrepancySeverity,
  DiscrepancyStatus,
  DiscrepancyType,
} from '../../src/modules/project/entities/discrepancy-log.entity';
import { ExternalApproval } from '../../src/modules/project/entities/external-approval.entity';
import { Project } from '../../src/modules/project/entities/project.entity';
import { SiteSurvey } from '../../src/modules/project/entities/site-survey.entity';
import { PmDesignAssetEntity } from '../../src/modules/project-management/entities/pm-design-asset.entity';
import { DrawingVerification } from '../../src/modules/project-management/entities/drawing-verification.entity';
import { DesignVerificationService } from '../../src/modules/project-management/services/design-verification.service';
import { Defect } from '../../src/modules/workflow/entities/defect.entity';
import { ProjectPhase } from '../../src/modules/workflow/entities/project-phase.entity';
import { QualityGateItem } from '../../src/modules/workflow/entities/quality-gate-item.entity';
import { QualityGate } from '../../src/modules/workflow/entities/quality-gate.entity';
import { WorkflowDocument } from '../../src/modules/workflow/entities/workflow-document.entity';

/**
 * BOQ-vs-drawing discrepancy detection from supplied drawing quantities (it
 * used to invent a drawing quantity at random).
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('Design discrepancy detection on a real PostgreSQL', () => {
  let ds: DataSource;
  let service: DesignVerificationService;
  let projectId: string;
  let sinkId: string;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        Project,
        BOQ,
        BOQItem,
        DiscrepancyLog,
        SiteSurvey,
        ExternalApproval,
        DrawingVerification,
        PmDesignAssetEntity,
        ProjectPhase,
        WorkflowDocument,
        QualityGate,
        QualityGateItem,
        Defect,
        Item,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT conname, conrelid::regclass AS t FROM pg_constraint
               WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
      END LOOP;
      FOR r IN SELECT table_name, column_name FROM information_schema.columns
               WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_default IS NULL
                 AND table_name IN ('projects', 'boqs', 'boq') AND column_name <> 'id' LOOP
        EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP NOT NULL', r.table_name, r.column_name);
      END LOOP; END $$;`);
    const repo = <T>(e: new () => T) => ds.getRepository(e as any) as any;
    service = new DesignVerificationService(
      repo(DiscrepancyLog),
      repo(SiteSurvey),
      repo(ExternalApproval),
      repo(Project),
      repo(BOQItem),
      repo(DrawingVerification),
      repo(PmDesignAssetEntity),
    );

    const [p] = await ds.query(
      `INSERT INTO ${ds.getMetadata(Project).tableName} (id) VALUES (gen_random_uuid()) RETURNING id`,
    );
    projectId = p.id;
    const [b] = await ds.query(
      `INSERT INTO ${ds.getMetadata(BOQ).tableName} (id, "projectId") VALUES (gen_random_uuid(), $1) RETURNING id`,
      [projectId],
    );
    const item = (p: Partial<BOQItem>) =>
      ds
        .getRepository(BOQItem)
        .save({ boq: { id: b.id }, unit: 'Nos', rate: 1, amount: 1, ...p } as any);
    sinkId = (await item({ itemCode: 'SNK-1', description: 'Sink unit', quantity: 4 })).id;
    await item({ itemCode: 'HOB-1', description: 'Hob', quantity: 2 });
    await item({ description: 'Wall cladding', quantity: 10 });
    await item({ itemCode: 'EXH-1', description: 'Exhaust hood', quantity: 1 });
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('refuses to guess without drawing quantities', async () => {
    await expect(service.detectDiscrepancies(projectId, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.detectDiscrepancies(projectId, { lines: [{ quantity: 1 }] }),
    ).rejects.toThrow(/boqItemId/);
    expect(await ds.getRepository(DiscrepancyLog).count()).toBe(0);
  });

  it('logs each real difference once, by id, code or description', async () => {
    const input = {
      drawingRef: 'DWG-101 rev B',
      lines: [
        { boqItemId: sinkId, quantity: 6 }, // more than quoted
        { itemCode: 'hob-1', quantity: 2 }, // matches (case-insensitive)
        { description: 'Wall Cladding ', quantity: 8 }, // less than quoted
        { itemCode: 'TRL-9', quantity: 3 }, // not in the BOQ; EXH-1 is not on the drawing
      ],
    };
    const out = await service.detectDiscrepancies(projectId, input);
    expect(out).toMatchObject({ checked: 4, found: 4, created: 4 });

    const logs = await ds.getRepository(DiscrepancyLog).find({ order: { description: 'ASC' } });
    expect(
      logs.every(
        (l) => l.type === DiscrepancyType.BOQ_VS_DWG && l.status === DiscrepancyStatus.OPEN,
      ),
    ).toBe(true);
    const by = (s: string) => logs.find((l) => l.description.includes(s))!;
    expect(by('SNK-1').description).toBe(
      'BOQ item SNK-1 Sink unit: BOQ qty 4, Drawing DWG-101 rev B qty 6.',
    );
    expect(by('SNK-1').severity).toBe(DiscrepancySeverity.CRITICAL);
    expect(by('Wall cladding').severity).toBe(DiscrepancySeverity.MEDIUM);
    expect(by('EXH-1').description).toMatch(/not on Drawing DWG-101 rev B/);
    expect(by('TRL-9').description).toMatch(/not in the BOQ/);
    expect(logs.some((l) => l.description.includes('HOB-1'))).toBe(false);

    // Same drawing again: nothing new.
    const again = await service.detectDiscrepancies(projectId, input);
    expect(again).toMatchObject({ found: 4, created: 0 });
    expect(await ds.getRepository(DiscrepancyLog).count()).toBe(4);
  });
});
