'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, ChevronDown, ChevronRight, Users, Banknote, Package, MapPin, Phone, Mail, Globe, Edit, Eye, Network } from 'lucide-react';
import { crmService } from '@/services/crm.service';
import { compactMoney, currencySign } from '@/lib/currency';

interface CustomerNode {
  id: string;
  name: string;
  type: 'parent' | 'subsidiary' | 'branch' | 'division';
  industry: string;
  location: string;
  contactPerson: string;
  email: string;
  phone: string;
  website?: string;
  employees: number;
  annualRevenue: number;
  accountValue: number;
  activeContracts: number;
  relationshipStart: string;
  status: 'active' | 'inactive' | 'pending';
  children?: CustomerNode[]; currency?: string;
}

interface HierarchyNodeProps {
  node: CustomerNode;
  level: number;
}

function HierarchyNode({ node, level }: HierarchyNodeProps) {
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(level < 2);

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'parent':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'subsidiary':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'branch':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'division':
        return 'bg-orange-100 text-orange-700 border-orange-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'parent':
        return <Building2 className="w-4 h-4" />;
      case 'subsidiary':
        return <Network className="w-4 h-4" />;
      case 'branch':
        return <MapPin className="w-4 h-4" />;
      case 'division':
        return <Package className="w-4 h-4" />;
      default:
        return <Building2 className="w-4 h-4" />;
    }
  };

  const hasChildren = node.children && (node.children ?? []).length > 0;
  const indentClass = `ml-${level * 8}`;

  return (
    <div className="mb-2">
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3">
          <div className="flex items-start gap-2">
            {/* Expand/Collapse Button */}
            {hasChildren && (
              <Button
                variant="ghost"
                onClick={() => setIsExpanded(!isExpanded)}
                className="mt-1"
              >
                {isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-gray-600" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-gray-600" />
                )}
              </Button>
            )}
            {!hasChildren && <div className="w-7"></div>}

            {/* Node Content */}
            <div className="flex-1">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${getTypeColor(node.type)}`}>
                    {getTypeIcon(node.type)}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{node.name}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTypeColor(node.type)}`}>
                        {(node.type ?? '').charAt(0).toUpperCase() + (node.type ?? '').slice(1)}
                      </span>
                      <span className="text-gray-600 text-sm">{node.industry}</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => router.push(`/crm/customers/view/${node.id}`)}
                  >
                    <Eye />
                    <span>View</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => router.push(`/crm/customers/edit/${node.id}`)}
                  >
                    <Edit />
                    <span>Edit</span>
                  </Button>
                </div>
              </div>

              {/* Contact Information */}
              <div className="grid grid-cols-2 gap-2 mb-2 pb-3 border-b border-gray-100">
                <div>
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-2">
                    <MapPin className="w-4 h-4" />
                    Location
                  </div>
                  <div className="text-gray-900 font-medium">{node.location}</div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-2">
                    <Users className="w-4 h-4" />
                    Contact Person
                  </div>
                  <div className="text-gray-900 font-medium">{node.contactPerson}</div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-2">
                    <Mail className="w-4 h-4" />
                    Email
                  </div>
                  <div className="text-blue-600 hover:underline cursor-pointer">{node.email}</div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-2">
                    <Phone className="w-4 h-4" />
                    Phone
                  </div>
                  <div className="text-gray-900">{node.phone}</div>
                </div>
                {node.website && (
                  <div>
                    <div className="flex items-center gap-2 text-gray-600 text-sm mb-2">
                      <Globe className="w-4 h-4" />
                      Website
                    </div>
                    <div className="text-blue-600 hover:underline cursor-pointer">{node.website}</div>
                  </div>
                )}
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-1">
                    <Users className="h-4 w-4 text-gray-400" />
                    Employees
                  </div>
                  <div className="text-xl font-semibold text-gray-900">
                    {(node.employees ?? 0).toLocaleString()}
                  </div>
                </div>

                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-1">
                    <Banknote className="h-4 w-4 text-gray-400" />
                    Annual Revenue
                  </div>
                  <div className="text-xl font-semibold text-gray-900">
                    {currencySign(node.currency)}{(node.annualRevenue / 1000000000).toFixed(1)}B
                  </div>
                </div>

                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-1">
                    <Banknote className="h-4 w-4 text-gray-400" />
                    Account Value
                  </div>
                  <div className="text-xl font-semibold text-gray-900">
                    {compactMoney(Number(node.accountValue) || 0, node.currency)}
                  </div>
                </div>

                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center gap-2 text-gray-600 text-sm mb-1">
                    <Package className="h-4 w-4 text-gray-400" />
                    Active Contracts
                  </div>
                  <div className="text-xl font-semibold text-gray-900">
                    {node.activeContracts}
                  </div>
                </div>
              </div>

              {/* Relationship Info */}
              <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center text-sm text-gray-600">
                <span>Customer since: {dateText(node.relationshipStart)}</span>
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                  node.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                }`}>
                  {node.status}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Children */}
      {hasChildren && isExpanded && (
        <div className="ml-12 mt-3 pl-4 border-l-2 border-gray-200">
          {node.children!.map((child) => (
            <HierarchyNode key={child.id} node={child} level={level + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CustomerHierarchyPage() {
  const router = useRouter();
  const [hierarchies, setHierarchies] = useState<CustomerNode[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const mapNode = (n: any): CustomerNode => ({
      id: String(n?.id ?? ''),
      name: n?.name ?? '',
      type: 'parent',
      industry: n?.industry ?? '',
      location: n?.location ?? '',
      contactPerson: n?.contactPerson ?? '',
      email: n?.email ?? '',
      phone: n?.phone ?? '',
      employees: Number(n?.employees ?? 0),
      annualRevenue: Number(n?.annualRevenue ?? 0),
      accountValue: Number(n?.lifetimeValue ?? 0),
      activeContracts: Number(n?.activeContracts ?? 0),
      relationshipStart: n?.relationshipStart ?? '',
      status: (n?.status === 'inactive' ? 'inactive' : 'active') as CustomerNode['status'],
      children: Array.isArray(n?.children) ? (n.children ?? []).map(mapNode) : [], currency: n?.currency,
    });
    (async () => {
      try {
        const data = await crmService.customers.getHierarchy();
        if (!active) return;
        const rows = Array.isArray(data) ? data : [];
        setHierarchies(rows.map(mapNode));
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'The customers could not be loaded.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const calculateTotalStats = () => {
    const calculateNode = (node: CustomerNode): any => {
      let total = {
        customers: 1,
        employees: node.employees,
        revenue: node.annualRevenue,
        accountValue: node.accountValue,
        contracts: node.activeContracts,
      };

      if (node.children) {
        (node.children ?? []).forEach((child) => {
          const childStats = calculateNode(child);
          total.customers += childStats.customers;
          total.employees += childStats.employees;
          total.revenue += childStats.revenue;
          total.accountValue += childStats.accountValue;
          total.contracts += childStats.contracts;
        });
      }

      return total;
    };

    let grandTotal = {
      customers: 0,
      employees: 0,
      revenue: 0,
      accountValue: 0,
      contracts: 0,
    };

    hierarchies.forEach((hierarchy) => {
      const stats = calculateNode(hierarchy);
      grandTotal.customers += stats.customers;
      grandTotal.employees += stats.employees;
      grandTotal.revenue += stats.revenue;
      grandTotal.accountValue += stats.accountValue;
      grandTotal.contracts += stats.contracts;
    });

    return grandTotal;
  };

  const stats = calculateTotalStats();

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}
      <div className="mb-2">
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{stats.customers}</div>
            <div className="text-gray-600">Total Entities</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Users className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{((Number(stats.employees) || 0) / 1000).toFixed(0)}K</div>
            <div className="text-gray-600">Total Employees</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Banknote className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">
              {currencySign()}{(stats.revenue / 1000000000).toFixed(1)}B
            </div>
            <div className="text-gray-600">Total Revenue</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Banknote className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">
              {compactMoney(Number(stats.accountValue) || 0)}
            </div>
            <div className="text-gray-600">Account Value</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Package className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{stats.contracts}</div>
            <div className="text-gray-600">Active Contracts</div>
          </div>
        </div>
      </div>

      {/* Hierarchy Tree */}
      <div className="space-y-2">
        {hierarchies.map((hierarchy) => (
          <HierarchyNode key={hierarchy.id} node={hierarchy} level={0} />
        ))}
      </div>
    </div>
  );
}
