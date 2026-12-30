/**
 * The contacts that play a role: those given the role on the Contacts screen
 * (crm_contacts.roles), and those whose job title is the role's name.
 */
interface RoleContact {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  position?: string | null;
  customerName?: string | null;
  lastContactDate?: Date | string | null;
  roles?: unknown;
}
interface ContactDeal {
  contactId?: string | null;
  stage: string;
  amount?: unknown;
  currency?: string | null;
}

const same = (a: unknown, b: string) =>
  typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

export function playsRole(contact: RoleContact, role: string): boolean {
  const given = Array.isArray(contact.roles) ? contact.roles : [];
  return given.some((r) => same(r?.role, role)) || same(contact.position, role);
}

/** The total and its currency; no total (null) when the deals are in different currencies. */
function value(deals: ContactDeal[]) {
  const currencies = new Set(deals.map((d) => d.currency ?? null));
  const total = deals.reduce((s, d) => s + (Number(d.amount) || 0), 0);
  return currencies.size > 1
    ? { total: null, currency: null }
    : { total, currency: [...currencies][0] ?? null };
}

/** Contacts of a role with their deals, and what those deals come to. */
export function roleMembers(role: string, contacts: RoleContact[], deals: ContactDeal[]) {
  const members = contacts.filter((c) => playsRole(c, role));
  const ids = new Set(members.map((c) => c.id));
  const own = deals.filter((d) => d.contactId && ids.has(d.contactId));
  const won = own.filter((d) => d.stage === 'closed_won').length;
  const closed = own.filter((d) => d.stage === 'closed_won' || d.stage === 'closed_lost').length;
  const all = value(own);
  return {
    contactCount: members.length,
    dealCount: own.length,
    avgDealSize: own.length && all.total !== null ? Math.round(all.total / own.length) : null,
    dealCurrency: all.currency,
    /** Won deals among the closed ones, in percent. */
    winRate: closed ? Math.round((won / closed) * 1000) / 10 : null,
    contacts: members.map((c) => {
      const mine = deals.filter((d) => d.contactId === c.id);
      const { total, currency } = value(mine);
      return {
        id: c.id,
        name: [c.firstName, c.lastName].filter(Boolean).join(' '),
        email: c.email ?? null,
        phone: c.phone ?? c.mobile ?? null,
        company: c.customerName ?? null,
        title: c.position ?? null,
        lastContactDate: c.lastContactDate ?? null,
        openDeals: mine.filter((d) => !d.stage.startsWith('closed_')).length,
        wonDeals: mine.filter((d) => d.stage === 'closed_won').length,
        totalValue: total,
        currency,
      };
    }),
  };
}
