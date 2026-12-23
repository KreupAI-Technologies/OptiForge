'use client';

import Link from 'next/link';

interface MegaMenuItem {
  id: string;
  name: string;
  href: string;
  description: string;
}

interface MegaMenuSection {
  id: string;
  name: string;
  items: MegaMenuItem[];
}

const megaMenuData: Record<string, MegaMenuSection[]> = {
  sales: [
    {
      id: 'crm',
      name: 'CRM',
      items: [
        { id: 'customers', name: 'Customers', href: '/crm/customers', description: 'Manage customer database and profiles' },
        { id: 'leads', name: 'Leads', href: '/crm/leads', description: 'Track and convert leads' },
        { id: 'contacts', name: 'Contacts', href: '/crm/contacts', description: 'Contact management system' },
        { id: 'interactions', name: 'Interactions', href: '/crm/interactions', description: 'Log customer interactions' },
      ],
    },
    {
      id: 'sales-ops',
      name: 'Sales Operations',
      items: [
        { id: 'rfp', name: 'RFP/Proposals', href: '/sales/rfp', description: 'Create and manage proposals' },
        { id: 'quotations', name: 'Quotations', href: '/sales/quotations', description: 'Generate customer quotes' },
        { id: 'orders', name: 'Sales Orders', href: '/sales/orders', description: 'Process and track orders' },
        { id: 'handover', name: 'Order Handover', href: '/sales/handover', description: 'Handover to production team' },
      ],
    },
    {
      id: 'estimation',
      name: 'Estimation & Costing',
      items: [
        { id: 'boq', name: 'BOQ Analysis', href: '/estimation/boq', description: 'Bill of quantities analysis' },
        { id: 'costing', name: 'Cost Estimation', href: '/estimation/costing', description: 'Calculate project costs' },
        { id: 'pricing', name: 'Pricing Strategy', href: '/estimation/pricing', description: 'Dynamic pricing models' },
      ],
    },
  ],
  operations: [
    {
      id: 'projects',
      name: 'Project Management',
      items: [
        { id: 'dashboard', name: 'Project Dashboard', href: '/project-management/1/dashboard', description: 'Overview and key metrics' },
        { id: 'gantt', name: 'Gantt Chart', href: '/project-management/gantt', description: 'Interactive timeline & dependencies' },
        { id: 'resources', name: 'Resource Management', href: '/project-management/resources', description: 'Allocation & capacity planning' },
        { id: 'budget', name: 'Budget Management', href: '/project-management/budget', description: 'Cost tracking & forecasting' },
        { id: 'tasks', name: 'Task Board', href: '/project-management/tasks', description: 'Kanban board for tasks' },
      ],
    },
    {
      id: 'production',
      name: 'Production',
      items: [
        { id: 'ppg', name: 'PPG Planning', href: '/production/ppg', description: 'Production planning group' },
        { id: 'work-orders', name: 'Work Orders', href: '/production/work-orders', description: 'Manufacturing work orders' },
        { id: 'scheduling', name: 'Production Scheduling', href: '/production/scheduling', description: 'Schedule production runs' },
        { id: 'floor', name: 'Shop Floor', href: '/production/floor', description: 'Floor operations management' },
        { id: 'quality', name: 'Quality Control', href: '/production/quality', description: 'QC and testing' },
      ],
    },
    {
      id: 'inventory',
      name: 'Inventory & Warehouse',
      items: [
        { id: 'warehouse', name: 'Warehouse Management', href: '/inventory/warehouse', description: 'Multi-warehouse operations' },
        { id: 'stock', name: 'Stock Management', href: '/inventory/stock', description: 'Real-time stock tracking' },
        { id: 'movements', name: 'Stock Movements', href: '/inventory/movements', description: 'Track material movements' },
        { id: 'transfers', name: 'Inter-Warehouse Transfers', href: '/inventory/transfers', description: 'Transfer between locations' },
      ],
    },
    {
      id: 'procurement',
      name: 'Procurement',
      items: [
        { id: 'requisitions', name: 'Purchase Requisitions', href: '/procurement/requisitions', description: 'Material requisitions' },
        { id: 'rfq', name: 'RFQ Management', href: '/procurement/rfq', description: 'Request for quotations' },
        { id: 'po', name: 'Purchase Orders', href: '/procurement/po', description: 'Create and track POs' },
        { id: 'vendors', name: 'Vendor Management', href: '/procurement/vendors', description: 'Supplier database' },
        { id: 'grn', name: 'Goods Receipt', href: '/procurement/grn', description: 'Receive and verify goods' },
        { id: 'purchase-returns', name: 'Purchase Returns', href: '/procurement/returns', description: 'Return goods, debit notes' },
      ],
    },
  ],
  projects: [
    {
      id: 'project-overview',
      name: 'Overview & Planning',
      items: [
        { id: 'pm-dashboard', name: 'Dashboard', href: '/project-management/dashboard', description: 'Overview & analytics' },
        { id: 'all-projects', name: 'All Projects', href: '/project-management', description: 'Project list' },
        { id: 'create-project', name: 'Create Project', href: '/project-management/create-enhanced', description: 'New project' },
        { id: 'analytics', name: 'Analytics', href: '/project-management/analytics', description: 'Project analytics' },
        { id: 'templates', name: 'Templates', href: '/project-management/templates', description: 'Project templates' },
        { id: 'project-types', name: 'Project Types', href: '/project-management/project-types', description: 'Type management' },
      ],
    },
    {
      id: 'project-execution',
      name: 'Execution & Tracking',
      items: [
        { id: 'deliverables', name: 'Deliverables', href: '/project-management/deliverables', description: 'Track deliverables' },
        { id: 'tasks', name: 'Tasks', href: '/project-management/tasks', description: 'Task management' },
        { id: 'schedule', name: 'Schedule', href: '/project-management/schedule', description: 'Gantt chart' },
        { id: 'timeline', name: 'Timeline', href: '/project-management/timeline', description: 'Project timeline' },
        { id: 'progress', name: 'Progress Tracking', href: '/project-management/progress', description: 'Track progress' },
        { id: 'wbs', name: 'WBS', href: '/project-management/wbs', description: 'Work breakdown structure' },
        { id: 'milestone-templates', name: 'Milestone Templates', href: '/project-management/milestone-templates', description: 'Milestone templates' },
      ],
    },
    {
      id: 'project-resources',
      name: 'Resources & Costs',
      items: [
        { id: 'resources', name: 'Resources', href: '/project-management/resources', description: 'Resource list' },
        { id: 'resource-allocation', name: 'Resource Allocation', href: '/project-management/resource-allocation', description: 'Allocate resources' },
        { id: 'resource-utilization', name: 'Resource Utilization', href: '/project-management/resource-utilization', description: 'Track utilization' },
        { id: 'budget', name: 'Budget', href: '/project-management/budget', description: 'Budget management' },
        { id: 'project-costing', name: 'Project Costing', href: '/project-management/project-costing', description: 'Cost tracking' },
        { id: 'profitability', name: 'Profitability', href: '/project-management/profitability', description: 'Profit analysis' },
        { id: 'labor-tracking', name: 'Labor Tracking', href: '/project-management/labor-tracking', description: 'Track labor costs' },
        { id: 'material-consumption', name: 'Material Consumption', href: '/project-management/material-consumption', description: 'Material usage' },
        { id: 'mrp', name: 'MRP', href: '/project-management/mrp', description: 'Material planning' },
      ],
    },
    {
      id: 'project-operations',
      name: 'Site & Operations',
      items: [
        { id: 'site-survey', name: 'Site Survey', href: '/project-management/site-survey', description: 'Site surveys' },
        { id: 'site-issues', name: 'Site Issues', href: '/project-management/site-issues', description: 'Site problems' },
        { id: 'installation-tracking', name: 'Installation Tracking', href: '/project-management/installation-tracking', description: 'Track installations' },
        { id: 'commissioning', name: 'Commissioning', href: '/project-management/commissioning', description: 'Commissioning tasks' },
        { id: 'quality-inspection', name: 'Quality Inspection', href: '/project-management/quality-inspection', description: 'Quality checks' },
        { id: 'customer-acceptance', name: 'Customer Acceptance', href: '/project-management/customer-acceptance', description: 'Acceptance tracking' },
      ],
    },
    {
      id: 'project-admin',
      name: 'Issues & Admin',
      items: [
        { id: 'issues', name: 'Issues', href: '/project-management/issues', description: 'Issue tracking' },
        { id: 'change-orders', name: 'Change Orders', href: '/project-management/change-orders', description: 'Change requests' },
        { id: 'documents', name: 'Documents', href: '/project-management/documents', description: 'Document management' },
        { id: 'reports', name: 'Reports', href: '/project-management/reports', description: 'Project reports' },
        { id: 'settings', name: 'Settings', href: '/project-management/settings', description: 'PM settings' },
      ],
    },
    {
      id: 'logistics',
      name: 'Logistics',
      items: [
        { id: 'shipping', name: 'Shipping Management', href: '/logistics/shipping', description: 'Manage shipments' },
        { id: 'tracking', name: 'Shipment Tracking', href: '/logistics/tracking', description: 'Track deliveries' },
        { id: 'carriers', name: 'Carrier Management', href: '/logistics/carriers', description: 'Manage logistics partners' },
      ],
    },
  ],
  admin: [
    {
      id: 'finance',
      name: 'Finance & Accounting',
      items: [
        { id: 'accounting', name: 'General Accounting', href: '/finance/accounting', description: 'General ledger and journals' },
        { id: 'invoices', name: 'Invoice Management', href: '/finance/invoices', description: 'Create and track invoices' },
        { id: 'payments', name: 'Payment Processing', href: '/finance/payments', description: 'Process payments' },
        { id: 'receivables', name: 'Accounts Receivable', href: '/finance/receivables', description: 'AR management' },
        { id: 'payables', name: 'Accounts Payable', href: '/finance/payables', description: 'AP management' },
      ],
    },
    {
      id: 'hr',
      name: 'Human Resources',
      items: [
        { id: 'employees', name: 'Employee Management', href: '/hr/employees', description: 'Employee records and profiles' },
        { id: 'recruitment', name: 'Recruitment', href: '/hr/recruitment', description: 'Requisitions, candidates, interviews and offers' },
        { id: 'attendance', name: 'Attendance System', href: '/hr/attendance', description: 'Time and attendance' },
        { id: 'payroll', name: 'Payroll Processing', href: '/hr/payroll', description: 'Salary processing' },
        { id: 'leave', name: 'Leave Management', href: '/hr/leave', description: 'Leave requests and approvals' },
        { id: 'performance', name: 'Performance Reviews', href: '/hr/performance', description: 'Employee performance' },
      ],
    },
    {
      id: 'workflow-automation',
      name: 'Workflow Automation',
      items: [
        { id: 'workflow-overview', name: 'Overview Dashboard', href: '/admin/workflow-overview', description: 'Central hub for workflows' },
        { id: 'workflows', name: 'Manage Workflows', href: '/admin/workflows', description: 'View and edit all workflows' },
        { id: 'workflow-builder', name: 'Workflow Builder', href: '/admin/workflows/builder', description: 'Create new workflows' },
        { id: 'pending-approvals', name: 'Pending Approvals', href: '/workflow/approvals', description: 'Review and action approvals' },
        { id: 'sla-analytics', name: 'SLA Analytics', href: '/admin/sla-analytics', description: 'Performance metrics & compliance' },
        { id: 'delay-analysis', name: 'Delay Analysis', href: '/admin/delay-analysis', description: 'Identify bottlenecks & delays' },
      ],
    },
    {
      id: 'system',
      name: 'System & Support',
      items: [
        { id: 'reports', name: 'Reports & Analytics', href: '/reports/analytics', description: 'Business intelligence' },
        { id: 'support', name: 'Support & Incidents', href: '/support/tickets', description: 'Help desk management' },
        { id: 'it-admin', name: 'IT Administration', href: '/it-admin/users', description: 'User and system settings' },
      ],
    },
  ],
};

interface MegaMenuProps {
  activeMenu: string | null;
  onClose: () => void;
}

export default function MegaMenu({ activeMenu, onClose }: MegaMenuProps) {
  if (!activeMenu || !megaMenuData[activeMenu]) {
    return null;
  }

  const sections = megaMenuData[activeMenu];

  return (
    <>
      <div className="fixed inset-x-0 bottom-0 top-12 z-40 bg-gray-950/20" onClick={onClose} />
      <div className="absolute left-0 right-0 top-full z-50 max-h-[80vh] overflow-y-auto border-b border-gray-200 bg-white shadow-lg">
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {sections.map((section) => (
            <div key={section.id}>
              <h3 className="border-b border-gray-200 px-2 pb-1.5 text-xs font-semibold text-gray-500">{section.name}</h3>
              <ul className="pt-1">
                {(section.items ?? []).map((item) => (
                  <li key={item.id}>
                    <Link href={item.href} onClick={onClose} className="block rounded px-2 py-1.5 hover:bg-gray-100">
                      <span className="block text-sm font-medium text-gray-900">{item.name}</span>
                      <span className="line-clamp-1 text-xs text-gray-500">{item.description}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex gap-4 border-t border-gray-200 bg-gray-50 px-6 py-2 text-xs">
          <Link href="/help" onClick={onClose} className="text-primary-700 hover:underline">
            Help and documentation
          </Link>
          <Link href="/support" onClick={onClose} className="text-primary-700 hover:underline">
            Contact support
          </Link>
        </div>
      </div>
    </>
  );
}
