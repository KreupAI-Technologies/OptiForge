'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Save, Clock, Trash2 } from 'lucide-react';
import { HrPagesService } from '@/services/hr-pages.service';

interface Module {
  id: string;
  title: string;
  duration: string; // e.g. "2 hours"
  type: 'video' | 'workshop' | 'quiz';
}

export default function CreateProgramPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    type: 'Internal',
    category: 'Technical',
    modules: [] as Module[],
    audienceMap: [] as string[]
  });

  const [newModule, setNewModule] = useState<Module>({
    id: '',
    title: '',
    duration: '',
    type: 'video'
  });
  const [submitting, setSubmitting] = useState(false);
  const [moduleError, setModuleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAddModule = () => {
    if (!newModule.title.trim() || !newModule.duration.trim()) {
      setModuleError('Enter a title and a duration for the module.');
      return;
    }
    setModuleError(null);
    setFormData(prev => ({
      ...prev,
      modules: [...prev.modules, { ...newModule, id: Date.now().toString() }]
    }));
    setNewModule({ id: '', title: '', duration: '', type: 'video' });
  };

  const handleRemoveModule = (id: string) => {
    setFormData(prev => ({
      ...prev,
      modules: (prev.modules ?? []).filter(m => m.id !== id)
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await HrPagesService.createTrainingProgram({
        title: formData.title,
        description: formData.description,
        category: formData.category,
        mode: formData.type,
        department: (formData.audienceMap ?? []).join(', '),
        modules: formData.modules.map(({ title, duration }) => ({ title, duration })),
        status: 'active',
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="p-3 space-y-3">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Create Program
          </h1>
          <p className="text-gray-500 mt-1">Design a new training program and curriculum.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Main Info */}
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Program Details
            </h3>
            <div className="space-y-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Program Title</label>
                <input
                  type="text"
                  required
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g., Advanced React Patterns"
                  value={formData.title}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
                  <select
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    value={formData.type}
                    onChange={e => setFormData({ ...formData, type: e.target.value })}
                  >
                    <option>Internal</option>
                    <option>External Workshop</option>
                    <option>Online Course</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                  <select
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                  >
                    <option>Technical</option>
                    <option>Soft Skills</option>
                    <option>Compliance</option>
                    <option>Leadership</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  rows={4}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="What will employees learn?"
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Curriculum Builder
            </h3>

            <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 space-y-2 mb-2">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <input
                  type="text"
                  placeholder="Module Title"
                  className="h-8 md:col-span-2 rounded border border-gray-300 px-2 text-sm"
                  value={newModule.title}
                  onChange={e => setNewModule({ ...newModule, title: e.target.value })}
                />
                <input
                  type="text"
                  placeholder="Duration (e.g. 1h)"
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                  value={newModule.duration}
                  onChange={e => setNewModule({ ...newModule, duration: e.target.value })}
                />
                <Button
                  variant="outline"
                  type="button"
                  onClick={handleAddModule}
                >
                  Add Module
                </Button>
              </div>
              {moduleError && <p role="alert" className="text-sm text-red-600">{moduleError}</p>}
            </div>

            <div className="space-y-2">
              {(formData.modules ?? []).length === 0 && (
                <p className="text-center text-gray-500 py-3 italic">No modules added yet.</p>
              )}
              {(formData.modules ?? []).map((module, index) => (
                <div key={module.id} className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-xs font-medium text-gray-600">
                      {index + 1}
                    </span>
                    <span className="font-medium text-gray-900">{module.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {module.duration}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveModule(module.id)}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar Info */}
        <div className="space-y-3">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Target Audience
            </h3>
            <div className="space-y-2">
              {['Engineering', 'Product', 'Design', 'Sales', 'Marketing', 'All Employees'].map(dept => (
                <label key={dept} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    className="rounded text-purple-600"
                    onChange={(e) => {
                      if (e.target.checked) {
                        setFormData(prev => ({ ...prev, audienceMap: [...prev.audienceMap, dept] }));
                      } else {
                        setFormData(prev => ({ ...prev, audienceMap: (prev.audienceMap ?? []).filter(d => d !== dept) }));
                      }
                    }}
                  />
                  <span className="text-gray-700">{dept}</span>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-purple-600 text-white font-medium rounded-lg hover:bg-purple-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {submitting ? 'Creating…' : 'Create Program'}
          </button>
        </div>
      </form>
    </div>
  );
}
