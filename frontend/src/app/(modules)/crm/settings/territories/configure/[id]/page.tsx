'use client';
import { ListSelect } from '@/components/ui/ListSelect';
import { Button } from '@/components/ui/button';
import { use } from 'react';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Settings, AlertCircle } from 'lucide-react';
import { crmService } from '@/services/crm.service';

interface ConfigureForm {
  name: string;
  priority: string;
  isActive: boolean;
  country: string;
  state: string;
  city: string;
}

export default function TerritoryConfigurePage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [form, setForm] = useState<ConfigureForm>({
    name: '',
    priority: '',
    isActive: true,
    country: '',
    state: '',
    city: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const t = (await crmService.territories.getById(params.id)) as any;
        if (cancelled) return;
        if (!t || !t.id) {
          setNotFound(true);
          return;
        }
        setForm({
          name: t.name ?? '',
          priority: t.priority != null ? String(t.priority) : '',
          isActive: t.isActive ?? true,
          country: t.country ?? '',
          state: t.state ?? '',
          city: t.city ?? '',
        });
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load territory');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    try {
      await crmService.territories.update(params.id, {
        name: form.name,
        priority: form.priority !== '' ? Number(form.priority) : undefined,
        isActive: form.isActive,
        country: form.country || undefined,
        state: form.state || undefined,
        city: form.city || undefined,
      });
      router.push('/crm/settings/territories');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save configuration');
      setIsSaving(false);
    }
  };

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center">
        <Button
          variant="outline"
          onClick={() => router.push('/crm/settings/territories')}
        >
          <ArrowLeft />
          <span>Back to Territories</span>
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading territory…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {notFound && !isLoading && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          Territory not found.
        </div>
      )}

      {!isLoading && !loadError && !notFound && (
        <form onSubmit={handleSubmit} className="bg-white rounded-lg border border-gray-200 p-3 space-y-3 max-w-3xl">
          <h1 className="text-xl font-semibold text-gray-900">Configure Territory</h1>

          {saveError && (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {saveError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Territory Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Country</label>
              <ListSelect list="countries" keepEmpty
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">State / Province</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
              <input
                type="number"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="rounded border-gray-300 text-blue-600"
                />
                <span className="text-sm text-gray-700">Active</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-gray-200">
            <Button
              variant="outline"
              type="button"
              onClick={() => router.push('/crm/settings/territories')}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
            >
              <Settings />
              {isSaving ? 'Saving…' : 'Save Configuration'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
