'use client'
import { Database, Shield, Users } from 'lucide-react'
export default function GovernedDataModels() {
  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
          Governed Data Models
        </h2>
        <p className="text-gray-600 mt-1">Centralized data governance with row-level security</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Database className="h-5 w-5 text-indigo-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">24</div>
          <div className="text-sm text-gray-600">Data Models</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Shield className="h-5 w-5 text-green-600 mb-3" />
          <div className="text-xl font-semibold text-green-600 mb-1">100%</div>
          <div className="text-sm text-gray-600">Governed</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Users className="h-5 w-5 text-blue-600 mb-3" />
          <div className="text-xl font-semibold text-blue-600 mb-1">156</div>
          <div className="text-sm text-gray-600">Active Users</div>
        </div>
      </div>
    </div>
  );
}
