'use client';

import { sessionFetch } from '@/lib/session';
import { useState, useEffect } from 'react';
import { CheckCircle, AlertCircle } from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export default function Page() {
  const [complianceScore, setComplianceScore] = useState(94);
  const [stats, setStats] = useState({ licenses: 0, activeAudits: 0, findings: 0, overdue: 0 });

  useEffect(() => {
    async function loadData() {
      try {
        const [licenseRes, auditRes] = await Promise.all([
          sessionFetch(`${API_BASE_URL}/hr/compliance-licenses/summary`, { credentials: 'include' }),
          sessionFetch(`${API_BASE_URL}/hr/compliance-audits/summary`, { credentials: 'include' }),
        ]);
        const licenseSummary = licenseRes.ok ? await licenseRes.json() : {};
        const auditSummary = auditRes.ok ? await auditRes.json() : {};
        setStats({
          licenses: licenseSummary?.total ?? 0,
          activeAudits: auditSummary?.total ?? 0,
          findings: licenseSummary?.findings ?? auditSummary?.findings ?? 0,
          overdue: licenseSummary?.overdue ?? auditSummary?.overdue ?? 0,
        });
      } catch {
        // keep defaults on failure
      }
    }
    loadData();
  }, []);

  return (
    <div className="p-3">
      <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2 mb-2">
        Compliance Dashboard
      </h1>
      <div className="grid grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-xs font-semibold text-gray-600">Compliance Score</p>
          <p className="text-xl font-semibold text-gray-900">{complianceScore}%</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-xs font-semibold text-gray-600">Active Licenses</p>
          <p className="text-xl font-semibold text-gray-900">{stats.licenses}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-xs font-semibold text-gray-600">Open Findings</p>
          <p className="text-xl font-semibold text-gray-900">{stats.findings}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-xs font-semibold text-gray-600">Overdue Items</p>
          <p className="text-xl font-semibold text-gray-900">{stats.overdue}</p>
        </div>
      </div>
      <div className="bg-white p-3 rounded-lg border border-gray-200">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Compliance Overview</h2>
        <div className="space-y-2">
          <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
            <span className="text-sm font-medium text-gray-900">Labor Laws</span>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </div>
          <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
            <span className="text-sm font-medium text-gray-900">POSH Compliance</span>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </div>
          <div className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg">
            <span className="text-sm font-medium text-gray-900">Safety Audits</span>
            <AlertCircle className="h-4 w-4 text-yellow-600" />
          </div>
        </div>
      </div>
    </div>
  );
}
