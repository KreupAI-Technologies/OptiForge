import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * One event -> message engine. it_notification_rules (alert rules on the
 * finance, procurement and IT admin notification screens) and
 * workflow_automation_rules (Workflow > Automation) both listened to every
 * workflow event, so the same event could be announced twice by two rule
 * lists. Each notification rule becomes an automation rule with one action
 * (same event, conditions, channel and recipients; title = rule name,
 * message = description followed by the event's fields), keeping its
 * active/paused state and fire count; then the old table goes.
 * Rules without a company never fired and are not carried over.
 */

const OPS: Record<string, string> = {
  eq: 'equals',
  '=': 'equals',
  neq: 'not_equals',
  '!=': 'not_equals',
  gt: 'greater_than',
  '>': 'greater_than',
  gte: 'at_least',
  '>=': 'at_least',
  lt: 'less_than',
  '<': 'less_than',
  lte: 'at_most',
  '<=': 'at_most',
  contains: 'contains',
  exists: 'is_set',
};

function conditions(c: any): Array<{ field: string; operator: string; value: string }> {
  if (!c || typeof c !== 'object') return [];
  const list: any[] = Array.isArray(c.all)
    ? c.all
    : typeof c.field === 'string'
      ? [c]
      : Object.entries(c).map(([field, value]) => ({ field, operator: 'eq', value }));
  return list
    .filter((x) => x && typeof x.field === 'string')
    .map((x) => ({
      field: x.field,
      operator: OPS[String(x.operator ?? 'eq')] ?? 'equals',
      value: String(x.value ?? ''),
    }));
}

function action(channel: string, recipients: unknown, name: string, description: string | null) {
  const c = String(channel ?? '')
    .toLowerCase()
    .replace(/[_\s]/g, '-');
  const type =
    c === 'sms' ? 'sms' : ['in-app', 'inapp', 'app', 'push'].includes(c) ? 'notify' : 'email';
  const list = Array.isArray(recipients)
    ? recipients
    : typeof recipients === 'string'
      ? recipients.split(/[,;\n]/)
      : [];
  const to: string[] = [];
  const users: string[] = [];
  for (const raw of list) {
    const r = String(raw ?? '').trim();
    if (!r) continue;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r) || /^\+?[0-9][0-9\s-]{6,}$/.test(r)) {
      if (type !== 'notify') to.push(r);
    } else users.push(r);
  }
  return {
    type,
    roles: [],
    users: [...new Set(users)],
    to: [...new Set(to)],
    title: name,
    message: description ?? '',
    includeDetails: true,
  };
}

export class MergeNotificationRulesIntoAutomation1798010000000 implements MigrationInterface {
  name = 'MergeNotificationRulesIntoAutomation1798010000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows: any[] = await queryRunner.query(
      `SELECT id, "companyId", name, description, event_type, channel, recipients, conditions, is_active, last_fired_at, fire_count, created_at FROM "it_notification_rules" WHERE "companyId" IS NOT NULL`,
    );
    for (const r of rows) {
      await queryRunner.query(
        `INSERT INTO "workflow_automation_rules" ("id", "companyId", "name", "description", "trigger", "triggerDetails", "status", "category", "priority", "conditions", "actions", "executionCount", "lastRun", "createdAt")
         VALUES ($1, $2, $3, $4, 'event', $5, $6, $7, 'medium', $8, $9, $10, $11, $12)
         ON CONFLICT ("id") DO NOTHING`,
        [
          r.id,
          r.companyId,
          r.name,
          r.description,
          r.event_type,
          r.is_active ? 'active' : 'paused',
          String(r.event_type).split(/[._]/)[0],
          JSON.stringify(conditions(r.conditions)),
          JSON.stringify([action(r.channel, r.recipients, r.name, r.description)]),
          r.fire_count ?? 0,
          r.last_fired_at ? new Date(r.last_fired_at).toISOString() : null,
          r.created_at,
        ],
      );
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "it_notification_rules"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The rules stay in workflow_automation_rules; only the empty table comes back.
    await queryRunner.query(`CREATE TABLE it_notification_rules (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          event_type character varying(150) NOT NULL,
          channel character varying(20) DEFAULT 'email'::character varying NOT NULL,
          recipients jsonb,
          conditions jsonb,
          is_active boolean DEFAULT true NOT NULL,
          created_at timestamp without time zone DEFAULT now() NOT NULL,
          updated_at timestamp without time zone DEFAULT now() NOT NULL,
          last_fired_at timestamp without time zone,
          fire_count integer DEFAULT 0 NOT NULL,
          CONSTRAINT "PK_00304b08eae751cfe61795e4a8e" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_5e762adce4d59dd9fdc7b65897" ON it_notification_rules USING btree ("companyId")`,
    );
  }
}
