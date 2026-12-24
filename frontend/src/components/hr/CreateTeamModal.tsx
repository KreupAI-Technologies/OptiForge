'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { X, Users, AlertCircle } from 'lucide-react';
import { currencySign } from '@/lib/currency';

interface CreateTeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void;
}

export function CreateTeamModal({ isOpen, onClose, onSubmit }: CreateTeamModalProps) {
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    department: '',
    teamLeadId: '',
    teamLeadName: '',
    teamLeadEmail: '',
    teamLeadPhone: '',
    location: '',
    shift: 'day',
    establishedDate: '',
    budgetAllocation: '',
    targetHeadcount: '',
    description: '',
    status: 'active'
  });

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center p-3 z-50">
      <div className="bg-white rounded-lg  w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 px-3 py-2 flex justify-between items-center rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              Create New Team
            </h2>
            <p className="text-gray-600 text-sm mt-1">Set up a new team with members and objectives</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-900 hover:bg-gray-100 rounded-full p-2 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-3">
          {/* Team Information Section */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Team Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Team Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="code"
                  value={formData.code}
                  onChange={handleChange}
                  maxLength={10}
                  placeholder="e.g., PL1, QCT"
                  className="h-8 w-full uppercase rounded border border-gray-300 px-2 text-sm"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Unique team code (max 10 characters)</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Team Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g., Production Line 1"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Department <span className="text-red-500">*</span>
                </label>
                <select
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                >
                  <option value="">Select Department</option>
                  <option value="Production">Production</option>
                  <option value="Quality">Quality</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Logistics">Logistics</option>
                  <option value="Research">Research</option>
                  <option value="Safety">Safety</option>
                  <option value="IT">IT</option>
                  <option value="Customer Service">Customer Service</option>
                  <option value="Finance">Finance</option>
                  <option value="HR">HR</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Location <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="location"
                  value={formData.location}
                  onChange={handleChange}
                  placeholder="e.g., Plant A - Floor 1"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Shift <span className="text-red-500">*</span>
                </label>
                <select
                  name="shift"
                  value={formData.shift}
                  onChange={handleChange}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                >
                  <option value="day">Day Shift (6 AM - 2 PM)</option>
                  <option value="general">General Shift (9 AM - 6 PM)</option>
                  <option value="night">Night Shift (10 PM - 6 AM)</option>
                  <option value="rotational">Rotational Shifts</option>
                  <option value="flexible">Flexible Hours</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Established Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  name="establishedDate"
                  value={formData.establishedDate}
                  onChange={handleChange}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Target Headcount
                </label>
                <input
                  type="number"
                  name="targetHeadcount"
                  value={formData.targetHeadcount}
                  onChange={handleChange}
                  min="1"
                  placeholder="e.g., 25"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Budget Allocation (Annual)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">{currencySign()}</span>
                  <input
                    type="number"
                    name="budgetAllocation"
                    value={formData.budgetAllocation}
                    onChange={handleChange}
                    min="0"
                    placeholder="e.g., 5000000"
                    className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Team Description
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={3}
                placeholder="Describe the team's objectives, responsibilities, and key focus areas..."
                className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          {/* Team Lead Details Section */}
          <div className="mb-3 bg-blue-50 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Team Lead Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Team Lead ID <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="teamLeadId"
                  value={formData.teamLeadId}
                  onChange={handleChange}
                  placeholder="e.g., EMP001"
                  className="h-8 w-full uppercase rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Team Lead Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="teamLeadName"
                  value={formData.teamLeadName}
                  onChange={handleChange}
                  placeholder="e.g., Rajesh Kumar"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  name="teamLeadEmail"
                  value={formData.teamLeadEmail}
                  onChange={handleChange}
                  placeholder="teamlead@company.com"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  name="teamLeadPhone"
                  value={formData.teamLeadPhone}
                  onChange={handleChange}
                  placeholder="+91 98765 43210"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>
            </div>
          </div>

          {/* Status Section */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Team Status</h3>
            <div className="flex gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="status"
                  value="active"
                  checked={formData.status === 'active'}
                  onChange={handleChange}
                  className="w-4 h-4 text-indigo-600"
                />
                <span className="text-sm font-medium text-gray-700">Active</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="status"
                  value="inactive"
                  checked={formData.status === 'inactive'}
                  onChange={handleChange}
                  className="w-4 h-4 text-indigo-600"
                />
                <span className="text-sm font-medium text-gray-700">Inactive</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="status"
                  value="on_hold"
                  checked={formData.status === 'on_hold'}
                  onChange={handleChange}
                  className="w-4 h-4 text-indigo-600"
                />
                <span className="text-sm font-medium text-gray-700">On Hold</span>
              </label>
            </div>
          </div>

          {/* Summary Card */}
          <div className="mb-2 bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-indigo-900 mb-2">Team Summary</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
              <div>
                <p className="text-gray-600 text-xs">Team Code</p>
                <p className="font-semibold text-gray-900">{formData.code || '-'}</p>
              </div>
              <div>
                <p className="text-gray-600 text-xs">Department</p>
                <p className="font-semibold text-gray-900">{formData.department || '-'}</p>
              </div>
              <div>
                <p className="text-gray-600 text-xs">Team Lead</p>
                <p className="font-semibold text-gray-900">{formData.teamLeadName || '-'}</p>
              </div>
              <div>
                <p className="text-gray-600 text-xs">Location</p>
                <p className="font-semibold text-gray-900">{formData.location || '-'}</p>
              </div>
            </div>
          </div>

          {/* Info Banner */}
          <div className="mb-2 bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <div className="flex gap-3">
              <AlertCircle className="w-4 h-4 text-yellow-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-yellow-800">
                <p className="font-semibold mb-1">Important Notes:</p>
                <ul className="list-disc list-inside space-y-1">
                  <li>Team code must be unique across the organization</li>
                  <li>Team lead will be notified via email upon team creation</li>
                  <li>You can add team members after creating the team</li>
                  <li>Budget allocation can be adjusted during annual planning</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
            >
              <Users />
              Create Team
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
