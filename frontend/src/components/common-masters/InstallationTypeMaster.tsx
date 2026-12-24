'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Hammer,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Banknote,
} from 'lucide-react';
import { manufacturingMastersService } from '@/services/manufacturing-masters.service';
import { commonMastersService } from '@/services/common-masters.service';
import { lookup } from '@/lib/lookup';
import { currencySign } from '@/lib/currency';

interface InstallationType {
  id: string;
  code: string;
  name: string;
  category: 'Wall-mounted' | 'Floor-standing' | 'Built-in' | 'Modular' | 'Island' | 'Under-counter';
  complexity: 'Simple' | 'Moderate' | 'Complex' | 'Highly Complex';
  requirements: {
    laborHours: number;
    skillLevel: 'Basic' | 'Intermediate' | 'Advanced' | 'Expert';
    teamSize: number;
    specialTools: string[];
  };
  prerequisites: string[];
  steps: string[];
  materials: string[];
  suitableFor: string[];
  estimatedCost: {
    min: number;
    max: number;
  };
  duration: {
    value: number;
    unit: string;
  };
  warranty: string;
  safetyRequirements: string[];
  certifications: string[];
  status: string;
  metadata?: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
  };
}

export default function InstallationTypeMaster() {
  const companyId = '123e4567-e89b-12d3-a456-426614174000';
  const [installationTypes, setInstallationTypes] = useState<InstallationType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<InstallationType | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterComplexity, setFilterComplexity] = useState<string>('All');

  const codeRef = React.useRef<HTMLInputElement>(null);
  const nameRef = React.useRef<HTMLInputElement>(null);
  const categoryRef = React.useRef<HTMLSelectElement>(null);
  const complexityRef = React.useRef<HTMLSelectElement>(null);
  const laborHoursRef = React.useRef<HTMLInputElement>(null);
  const teamSizeRef = React.useRef<HTMLInputElement>(null);
  const skillLevelRef = React.useRef<HTMLSelectElement>(null);
  const costMinRef = React.useRef<HTMLInputElement>(null);
  const costMaxRef = React.useRef<HTMLInputElement>(null);
  const statusRef = React.useRef<HTMLSelectElement>(null);

  useEffect(() => {
    fetchInstallationTypes();
  }, []);

  const fetchInstallationTypes = async () => {
    try {
      setIsLoading(true);
      const data = await manufacturingMastersService.getAllInstallationTypes(companyId);

      const mapped: InstallationType[] = data.map(it => ({
        id: it.id,
        code: it.code,
        name: it.name,
        category: it.category as any,
        complexity: it.complexity as any,
        requirements: {
          laborHours: it.requirements?.laborHours || 0,
          skillLevel: it.requirements?.skillLevel as any || 'Intermediate',
          teamSize: it.requirements?.teamSize || 1,
          specialTools: it.requirements?.specialTools || []
        },
        prerequisites: it.prerequisites,
        steps: it.steps,
        materials: it.materials,
        suitableFor: it.suitableFor,
        estimatedCost: {
          min: it.costMin,
          max: it.costMax
        },
        duration: {
          value: it.durationValue || 0,
          unit: it.durationUnit || 'hours'
        },
        warranty: it.warranty || '',
        safetyRequirements: it.safetyRequirements,
        certifications: it.certifications,
        status: it.status
      }));

      setInstallationTypes(mapped);
    } catch (error) {
      console.error('Error fetching installation types:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEdit = (type: InstallationType) => {
    setSelectedType(type);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    const code = codeRef.current?.value?.trim() || '';
    const name = nameRef.current?.value?.trim() || '';
    const category = categoryRef.current?.value || '';
    const complexity = complexityRef.current?.value || '';
    const laborHours = Number(laborHoursRef.current?.value);
    const teamSize = Number(teamSizeRef.current?.value);
    const skillLevel = skillLevelRef.current?.value || '';
    const costMin = Number(costMinRef.current?.value);
    const costMax = Number(costMaxRef.current?.value);
    const status = statusRef.current?.value || '';

    if (!code || !name) {
      alert('Code and Name are required');
      return;
    }

    const payload = {
      code,
      name,
      companyId,
      category,
      complexity,
      status,
      requirements: { laborHours, teamSize, skillLevel },
      costMin,
      costMax,
    };

    try {
      if (selectedType) {
        await commonMastersService.updateInstallationType(selectedType.id, payload as any);
      } else {
        await commonMastersService.createInstallationType(payload as any);
      }
      setIsModalOpen(false);
      await fetchInstallationTypes();
    } catch (error) {
      console.error('Error saving installation type:', error);
      alert('Failed to save installation type');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this installation type?')) {
      try {
        await commonMastersService.deleteInstallationType(id);
        await fetchInstallationTypes();
      } catch (error) {
        console.error('Error deleting installation type:', error);
        alert('Failed to delete installation type');
      }
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      'Active': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Inactive': { bg: 'bg-gray-100', text: 'text-gray-800', icon: XCircle },
      'Under Review': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Clock }
    };
    const config = lookup(statusConfig, status);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {status}
      </span>
    );
  };

  const getComplexityBadge = (complexity: string) => {
    const complexityConfig = {
      'Simple': 'bg-green-100 text-green-800',
      'Moderate': 'bg-blue-100 text-blue-800',
      'Complex': 'bg-orange-100 text-orange-800',
      'Highly Complex': 'bg-red-100 text-red-800'
    };
    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${complexityConfig[complexity as keyof typeof complexityConfig]}`}>
        {complexity}
      </span>
    );
  };

  const filteredTypes = useMemo(() => {
    return installationTypes.filter(type => {
      const matchesSearch = (type.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (type.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (type.category ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesComplexity = filterComplexity === 'All' || type.complexity === filterComplexity;
      return matchesSearch && matchesComplexity;
    });
  }, [installationTypes, searchTerm, filterComplexity]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Installation Type Master</h1>
        <p className="text-gray-600">Manage installation methods, requirements, and labor specifications</p>
      </div>

      <div className="bg-white rounded-lg">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search installation types..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <select
                value={filterComplexity}
                onChange={(e) => setFilterComplexity(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Complexity</option>
                <option value="Simple">Simple</option>
                <option value="Moderate">Moderate</option>
                <option value="Complex">Complex</option>
                <option value="Highly Complex">Highly Complex</option>
              </select>
            </div>
            <Button
              onClick={() => {
                setSelectedType(null);
                setIsModalOpen(true);
              }}
            >
              <Plus />
              Add Installation Type
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Installation Type
                </th>
                <th>
                  Category & Complexity
                </th>
                <th>
                  Requirements
                </th>
                <th>
                  Duration & Cost
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredTypes.map((type) => (
                <tr key={type.id}>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{type.name}</div>
                      <div className="text-xs text-gray-500">{type.code}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="flex items-center gap-1 mb-1">
                        <Hammer className="h-4 w-4 text-gray-400" />
                        <span>{type.category}</span>
                      </div>
                      {getComplexityBadge(type.complexity)}
                    </div>
                  </td>
                  <td>
                    <div className="text-xs space-y-1">
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-gray-400" />
                        <span>{type.requirements.laborHours} hrs</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Users className="h-3 w-3 text-gray-400" />
                        <span>{type.requirements.teamSize} person(s)</span>
                      </div>
                      <div className="text-gray-500">{type.requirements.skillLevel}</div>
                    </div>
                  </td>
                  <td>
                    <div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-blue-500" />
                        <span>{type.duration.value} {type.duration.unit}</span>
                      </div>
                      <div className="flex items-center gap-1 text-green-600 font-medium mt-1">
                        <Banknote className="h-3 w-3" />
                        {currencySign()}{type.estimatedCost.min} - {currencySign()}{type.estimatedCost.max}
                      </div>
                    </div>
                  </td>
                  <td>
                    {getStatusBadge(type.status)}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(type)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(type.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-sm font-semibold">
                {selectedType ? 'Edit Installation Type' : 'Add New Installation Type'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700">
                ✕
              </button>
            </div>

            <div className="p-3 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Code *
                    </label>
                    <input
                      ref={codeRef}
                      type="text"
                      defaultValue={selectedType?.code}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="INST-XXX-XXX"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Name *
                    </label>
                    <input
                      ref={nameRef}
                      type="text"
                      defaultValue={selectedType?.name}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Installation type name"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Category *
                    </label>
                    <select
                      ref={categoryRef}
                      defaultValue={selectedType?.category || 'Floor-standing'}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Wall-mounted">Wall-mounted</option>
                      <option value="Floor-standing">Floor-standing</option>
                      <option value="Built-in">Built-in</option>
                      <option value="Modular">Modular</option>
                      <option value="Island">Island</option>
                      <option value="Under-counter">Under-counter</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Complexity *
                    </label>
                    <select
                      ref={complexityRef}
                      defaultValue={selectedType?.complexity || 'Moderate'}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Simple">Simple</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Complex">Complex</option>
                      <option value="Highly Complex">Highly Complex</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Labor Hours *
                    </label>
                    <input
                      ref={laborHoursRef}
                      type="number"
                      defaultValue={selectedType?.requirements.laborHours}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Team Size *
                    </label>
                    <input
                      ref={teamSizeRef}
                      type="number"
                      defaultValue={selectedType?.requirements.teamSize}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Skill Level *
                    </label>
                    <select
                      ref={skillLevelRef}
                      defaultValue={selectedType?.requirements.skillLevel || 'Intermediate'}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Basic">Basic</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                      <option value="Expert">Expert</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Min Cost ({currencySign()}) *
                    </label>
                    <input
                      ref={costMinRef}
                      type="number"
                      defaultValue={selectedType?.estimatedCost.min}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Max Cost ({currencySign()}) *
                    </label>
                    <input
                      ref={costMaxRef}
                      type="number"
                      defaultValue={selectedType?.estimatedCost.max}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    ref={statusRef}
                    defaultValue={selectedType?.status || 'Active'}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Under Review">Under Review</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-gray-200 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </Button>
              <Button onClick={handleSave}>
                Save Installation Type
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
