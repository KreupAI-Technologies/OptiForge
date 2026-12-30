'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useSavedFilters } from '@/lib/crm/use-saved-filters';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Trash2, Phone, Mail, Building2, User, Users, Star, TrendingUp, Download, Upload, Filter, Save, List, X, Linkedin, Calendar, MapPin, Briefcase, Clock } from 'lucide-react';
import { ConfirmDialog, useToast } from '@/components/ui';
import { EmptyState } from '@/components/ui/EmptyState';
import { dateText } from '@/lib/date-text';
import { ContactService, Contact, ContactRole, Department, ContactRoleData } from '@/services/contact.service';
import { crmService } from '@/services/crm.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { openUrl } from '@/lib/safe-url';
import { compactMoney } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart, useListValues } from '@/lib/option-lists';

interface ContactList {
  id: string;
  name: string;
  description: string;
  contactCount: number;
}

interface SavedFilter {
  id: string;
  name: string;
  filters: {
    status: string;
    role: string;
    department: string;
    customer: string;
    location: string;
    dateFrom: string;
    dateTo: string;
  };
}

const statusColors = {
  active: 'bg-green-100 text-green-700',
  inactive: 'bg-gray-100 text-gray-700',
  vip: 'bg-purple-100 text-purple-700',
};

const typeColors = {
  primary: 'bg-blue-100 text-blue-700',
  secondary: 'bg-indigo-100 text-indigo-700',
  billing: 'bg-orange-100 text-orange-700',
  technical: 'bg-teal-100 text-teal-700',
};

const roleColors: Record<ContactRole, string> = {
  'Decision Maker': 'bg-purple-100 text-purple-700 border-purple-300',
  'Influencer': 'bg-blue-100 text-blue-700 border-blue-300',
  'User': 'bg-green-100 text-green-700 border-green-300',
  'Gatekeeper': 'bg-orange-100 text-orange-700 border-orange-300',
  'Technical Buyer': 'bg-teal-100 text-teal-700 border-teal-300',
  'Economic Buyer': 'bg-indigo-100 text-indigo-700 border-indigo-300',
};


export default function ContactsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [dateFromFilter, setDateFromFilter] = useState('');
  const [dateToFilter, setDateToFilter] = useState('');
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showSaveFilterDialog, setShowSaveFilterDialog] = useState(false);
  const { filters: savedFilters, add: addSavedFilter } = useSavedFilters<SavedFilter>('contacts');
  const [filterName, setFilterName] = useState('');
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showAddToListDialog, setShowAddToListDialog] = useState(false);
  const [contactLists, setContactLists] = useState<ContactList[]>([]);
  const [listsLoading, setListsLoading] = useState(false);
  const [showCreateListForm, setShowCreateListForm] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [showRoleDropdown, setShowRoleDropdown] = useState<string | null>(null);
  const [showAddRoleDialog, setShowAddRoleDialog] = useState<string | null>(null);
  const [newRoleData, setNewRoleData] = useState<{ role: ContactRole; department: Department }>({
    role: listStart('crm_contacts_role'),
    department: listStart('department')
  });


  // The roles set up on the Contact Roles screen, and the values of the dropdown list.
  const listedRoles = useListValues('crm_contacts_role');
  const [definedRoles, setDefinedRoles] = useState<string[]>([]);
  useEffect(() => {
    crmService.contactRoles
      .getAll()
      .then((rows) => setDefinedRoles(rows.filter((r) => r.status !== 'inactive').map((r) => r.name)))
      .catch(() => setDefinedRoles([]));
  }, []);
  const roleNames = [...new Set([...definedRoles, ...listedRoles])];

  // Fetch contacts data on mount
  useEffect(() => {
    async function fetchContacts() {
      try {
        setIsLoading(true);
        setError(null);
        const data = await ContactService.getAllContacts();
        setContacts(data);
      } catch (err) {
        console.error('Failed to fetch contacts:', err);
        setError(err instanceof Error ? err : new Error('Failed to fetch contacts'));
        setContacts([]);
        addToast({
          title: 'Connection Error',
          message: 'Unable to connect to server. Please try again.',
          variant: 'warning'
        });
      } finally {
        setIsLoading(false);
      }
    }
    fetchContacts();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return;

      if (e.key === 'd' || e.key === 'D') {
        if (selectedContacts.size > 0) {
          e.preventDefault();
          setShowBulkDeleteDialog(true);
        }
      } else if (e.key === 'e' || e.key === 'E') {
        if (selectedContacts.size > 0) {
          e.preventDefault();
          handleExport();
        }
      } else if (e.key === 'v' || e.key === 'V') {
        const firstSelected = Array.from(selectedContacts)[0];
        if (firstSelected) {
          e.preventDefault();
          const contact = contacts.find(c => c.id === firstSelected);
          if (contact) handleViewContact(contact);
        }
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [selectedContacts, contacts]);

  const filteredContacts = contacts.filter((contact) => {
    const fullName = `${contact.firstName} ${contact.lastName}`;
    const matchesSearch =
      fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (contact.company ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (contact.email ?? '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || contact.status === statusFilter;

    const matchesRole = roleFilter === 'all' || (contact.roles ?? []).some(r => r.role === roleFilter);

    const matchesDepartment = departmentFilter === 'all' || contact.department === departmentFilter;

    const matchesCustomer = customerFilter === 'all' || contact.company === customerFilter;

    const matchesLocation = locationFilter === 'all' || contact.location === locationFilter;

    let matchesDateRange = true;
    if (dateFromFilter && contact.lastContactDate) {
      matchesDateRange = matchesDateRange && contact.lastContactDate >= dateFromFilter;
    }
    if (dateToFilter && contact.lastContactDate) {
      matchesDateRange = matchesDateRange && contact.lastContactDate <= dateToFilter;
    }

    return matchesSearch && matchesStatus && matchesRole && matchesDepartment &&
           matchesCustomer && matchesLocation && matchesDateRange;
  });

  // Pagination logic

  const stats = {
    total: contacts.length,
    active: contacts.filter((c) => c.status === 'active').length,
    vip: contacts.filter((c) => c.status === 'vip').length,
    totalValue: contacts.reduce((sum, c) => sum + (Number(c.value) || 0), 0),
  };

  // Get unique values for filters
  const uniqueCompanies = Array.from(new Set(contacts.map(c => c.company))).sort();
  const uniqueLocations = Array.from(new Set(contacts.map(c => c.location).filter(Boolean))).sort();

  const handleDeleteContact = (contact: Contact) => {
    setContactToDelete(contact);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!contactToDelete) return;
    const target = contactToDelete;
    try {
      await ContactService.deleteContact(target.id);
      setContacts((prev) => prev.filter((c) => c.id !== target.id));
      setSelectedContacts((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
      addToast({
        title: 'Contact Deleted',
        message: `${target.firstName} ${target.lastName} has been removed.`,
        variant: 'success'
      });
    } catch (err) {
      addToast({
        title: 'Delete Failed',
        message: err instanceof Error ? err.message : 'The contact could not be deleted.',
        variant: 'error'
      });
    } finally {
      setShowDeleteDialog(false);
      setContactToDelete(null);
    }
  };

  const handleBulkDelete = () => {
    setShowBulkDeleteDialog(true);
  };

  const confirmBulkDelete = async () => {
    const ids = Array.from(selectedContacts);
    const results = await Promise.allSettled(ids.map((id) => ContactService.deleteContact(id)));
    const deleted = new Set(ids.filter((_, i) => results[i].status === 'fulfilled'));
    const failed = ids.length - deleted.size;
    setContacts((prev) => prev.filter((c) => !deleted.has(c.id)));
    setSelectedContacts(new Set(ids.filter((id) => !deleted.has(id))));
    setShowBulkDeleteDialog(false);
    if (deleted.size > 0) {
      addToast({
        title: 'Contacts Deleted',
        message: `${deleted.size} contact${deleted.size > 1 ? 's' : ''} deleted.`,
        variant: 'success'
      });
    }
    if (failed > 0) {
      addToast({
        title: 'Some Deletes Failed',
        message: `${failed} contact${failed > 1 ? 's' : ''} could not be deleted and stay selected.`,
        variant: 'error'
      });
    }
  };

  const handleViewContact = (contact: Contact) => {
    router.push(`/crm/contacts/view/${contact.id}`);
  };

  const handleSelectAll = () => {
    if (selectedContacts.size === filteredContacts.length) {
      setSelectedContacts(new Set());
    } else {
      setSelectedContacts(new Set(filteredContacts.map(c => c.id)));
    }
  };

  const handleSelectContact = (contactId: string) => {
    const newSelected = new Set(selectedContacts);
    if (newSelected.has(contactId)) {
      newSelected.delete(contactId);
    } else {
      newSelected.add(contactId);
    }
    setSelectedContacts(newSelected);
  };

  const handleExport = () => {
    const contactsToExport = selectedContacts.size > 0
      ? contacts.filter(c => selectedContacts.has(c.id))
      : filteredContacts;

    const csvContent = [
      ['First Name', 'Last Name', 'Company', 'Email', 'Phone', 'Position', 'Type', 'Status', 'Value', 'Roles', 'Department', 'Location', 'Last Contact'].join(','),
      ...contactsToExport.map(c => [
        c.firstName,
        c.lastName,
        c.company,
        c.email,
        c.phone,
        c.position,
        c.type,
        c.status,
        c.value,
        (c.roles ?? []).map(r => r.role).join('; '),
        c.department || '',
        c.location || '',
        c.lastContactDate || ''
      ].join(','))
    ].join('\n');

    const blob = new Blob([neutralizeCsvFormulas(csvContent)], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contacts_export_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

    addToast({
      title: 'Export Successful',
      message: `Exported ${contactsToExport.length} contact${contactsToExport.length > 1 ? 's' : ''} to CSV.`,
      variant: 'success'
    });
  };

  const saveRoles = async (contactId: string, roles: ContactRoleData[], done: string) => {
    try {
      const saved = await ContactService.updateContact(contactId, { roles });
      setContacts(prev => prev.map(c => (c.id === contactId ? { ...c, roles: saved.roles } : c)));
      addToast({ title: 'Roles saved', message: done, variant: 'success' });
      return true;
    } catch (err) {
      addToast({
        title: 'Roles not saved',
        message: err instanceof Error ? err.message : 'The contact could not be updated.',
        variant: 'error'
      });
      return false;
    }
  };

  const rolesOf = (contactId: string) => contacts.find(c => c.id === contactId)?.roles ?? [];

  const handleUpdateRole = async (contactId: string, roleId: string, newRole: ContactRole) => {
    setShowRoleDropdown(null);
    await saveRoles(
      contactId,
      rolesOf(contactId).map(r => (r.id === roleId ? { ...r, role: newRole } : r)),
      'Contact role updated.'
    );
  };

  const handleAddRole = async (contactId: string) => {
    const roles = rolesOf(contactId);
    const saved = await saveRoles(
      contactId,
      [...roles, { id: `r${Date.now()}`, ...newRoleData, isPrimary: roles.length === 0 }],
      'New role added to contact.'
    );
    if (!saved) return;
    setShowAddRoleDialog(null);
    setNewRoleData({ role: listStart('crm_contacts_role'), department: listStart('department') });
  };

  const handleSaveFilter = async () => {
    if (!filterName.trim()) {
      addToast({
        title: 'Error',
        message: 'Please enter a filter name.',
        variant: 'error'
      });
      return;
    }

    const newFilter: SavedFilter = {
      id: `filter_${Date.now()}`,
      name: filterName,
      filters: {
        status: statusFilter,
        role: roleFilter,
        department: departmentFilter,
        customer: customerFilter,
        location: locationFilter,
        dateFrom: dateFromFilter,
        dateTo: dateToFilter,
      }
    };

    try {
      await addSavedFilter(newFilter);
    } catch (err) {
      addToast({
        title: 'Filter not saved',
        message: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
      return;
    }
    setShowSaveFilterDialog(false);
    setFilterName('');
    addToast({
      title: 'Filter Saved',
      message: `Filter "${newFilter.name}" saved successfully.`,
      variant: 'success'
    });
  };

  const handleLoadFilter = (filter: SavedFilter) => {
    setStatusFilter(filter.filters.status);
    setRoleFilter(filter.filters.role);
    setDepartmentFilter(filter.filters.department);
    setCustomerFilter(filter.filters.customer);
    setLocationFilter(filter.filters.location);
    setDateFromFilter(filter.filters.dateFrom);
    setDateToFilter(filter.filters.dateTo);
    addToast({
      title: 'Filter Loaded',
      message: `Filter "${filter.name}" applied.`,
      variant: 'success'
    });
  };

  const handleClearFilters = () => {
    setStatusFilter('all');
    setRoleFilter('all');
    setDepartmentFilter('all');
    setCustomerFilter('all');
    setLocationFilter('all');
    setDateFromFilter('');
    setDateToFilter('');
    addToast({
      title: 'Filters Cleared',
      message: 'All filters have been reset.',
      variant: 'info'
    });
  };

  // Activities logged against the contacts about to be deleted (they are kept, but lose their contact link).
  const [deleteImpact, setDeleteImpact] = useState<{ label: string; count: number }[] | undefined>(undefined);
  useEffect(() => {
    const ids = showDeleteDialog && contactToDelete
      ? [contactToDelete.id]
      : showBulkDeleteDialog ? Array.from(selectedContacts) : [];
    setDeleteImpact(undefined);
    if (ids.length === 0) return;
    let cancelled = false;
    Promise.all(ids.map((contactId) => crmService.activityRecords.getAll({ contactId })))
      .then((lists) => {
        if (cancelled) return;
        const all = lists.flat();
        const ofType = (type: string) => all.filter((a) => (a.type || '').toLowerCase() === type).length;
        setDeleteImpact([
          ...(ids.length > 1 ? [{ label: 'Contacts to Delete', count: ids.length }] : []),
          { label: 'Logged Activities', count: all.length },
          { label: 'Meetings', count: ofType('meeting') },
          { label: 'Emails', count: ofType('email') },
          { label: 'Calls', count: ofType('call') },
        ]);
      })
      .catch(() => { if (!cancelled) setDeleteImpact(undefined); });
    return () => { cancelled = true; };
  }, [showDeleteDialog, showBulkDeleteDialog, contactToDelete, selectedContacts]);

  // Refresh function
  const handleRefresh = async () => {
    try {
      setIsLoading(true);
      const data = await ContactService.getAllContacts();
      setContacts(data);
      addToast({
        title: 'Refreshed',
        message: 'Contact data has been refreshed.',
        variant: 'success'
      });
    } catch (err) {
      addToast({
        title: 'Refresh Failed',
        message: 'Unable to refresh data. Please try again.',
        variant: 'error'
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Load contact lists from backend when the Add-to-List dialog opens
  const fetchContactLists = async () => {
    try {
      setListsLoading(true);
      const data = await crmService.contactLists.getAll();
      const normalized: ContactList[] = (Array.isArray(data) ? data : []).map((l: any) => ({
        id: String(l.id),
        name: l.name ?? 'Untitled List',
        description: l.description ?? '',
        contactCount: l.contactCount ?? l.contacts?.length ?? 0,
      }));
      setContactLists(normalized);
    } catch (err) {
      console.error('Failed to fetch contact lists:', err);
      setContactLists([]);
    } finally {
      setListsLoading(false);
    }
  };

  useEffect(() => {
    if (showAddToListDialog) {
      fetchContactLists();
    }
  }, [showAddToListDialog]);

  const handleAddSelectedToList = async (list: ContactList) => {
    const count = selectedContacts.size;
    try {
      await crmService.contactLists.addMembers(list.id, Array.from(selectedContacts));
      addToast({
        title: 'Added to List',
        message: `${count} contact${count > 1 ? 's' : ''} added to "${list.name}".`,
        variant: 'success'
      });
      setShowAddToListDialog(false);
      setSelectedContacts(new Set());
    } catch (err) {
      addToast({
        title: 'Failed to Add',
        message: 'Unable to add contacts to the list. Please try again.',
        variant: 'error'
      });
    }
  };

  const handleCreateList = async () => {
    if (!newListName.trim()) {
      addToast({ title: 'Error', message: 'Please enter a list name.', variant: 'error' });
      return;
    }
    try {
      const created = await crmService.contactLists.create({
        name: newListName.trim(),
      });
      if (selectedContacts.size > 0 && created?.id) {
        await crmService.contactLists.addMembers(created.id, Array.from(selectedContacts));
      }
      addToast({
        title: 'List Created',
        message: `List "${newListName.trim()}" created successfully.`,
        variant: 'success'
      });
      setNewListName('');
      setShowCreateListForm(false);
      await fetchContactLists();
      // Auto-assign selected contacts to the new list when possible
      if (selectedContacts.size > 0 && created?.id) {
        setShowAddToListDialog(false);
        setSelectedContacts(new Set());
      }
    } catch (err) {
      addToast({
        title: 'Failed to Create List',
        message: 'Unable to create the list. Please try again.',
        variant: 'error'
      });
    }
  };

  // Show loading skeleton on initial load
  if (isLoading && contacts.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2">
        <div className="animate-pulse">
          <div className="h-10 bg-gray-200 rounded w-1/4 mb-2"></div>
          <div className="grid grid-cols-4 gap-2 mb-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-gray-200 rounded"></div>
            ))}
          </div>
          <div className="bg-gray-200 rounded h-96"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {/* Stats with Add Button */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Contacts</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
              </div>
              <Users className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Contacts</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.active}</p>
              </div>
              <User className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">VIP Contacts</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.vip}</p>
              </div>
              <Star className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Value</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalValue) || 0)}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/crm/contacts/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Add Contact</span>
        </Button>
      </div>

      {/* Bulk Actions Bar */}
      {selectedContacts.size > 0 && (
        <div className="mb-2 bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-sm font-medium text-blue-900">
              {selectedContacts.size} contact{selectedContacts.size > 1 ? 's' : ''} selected
            </span>
            <button
              onClick={() => setSelectedContacts(new Set())}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              Clear Selection
            </button>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              onClick={() => setShowAddToListDialog(true)}
            >
              <List />
              <span>Add to List</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              <span>Export</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleBulkDelete}
              className="text-red-700"
            >
              <Trash2 />
              <span>Delete</span>
            </Button>
          </div>
        </div>
      )}

      {/* Filters and Actions */}
      <div className="mb-3 space-y-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search contacts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="vip">VIP</option>
          </select>
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className={`flex items-center space-x-2 px-4 py-2 border rounded-lg transition-colors ${
              showAdvancedFilters ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Filter className="h-4 w-4" />
            <span>Advanced Filters</span>
          </button>
          <Button
            variant="outline"
            onClick={() => setShowImportDialog(true)}
          >
            <Upload />
            <span>Import</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>

        {/* Advanced Filters Panel */}
        {showAdvancedFilters && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Roles</option>
                  {roleNames.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <ListSelect list="department" keepEmpty
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Departments</option>
                </ListSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Customer/Account</label>
                <select
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Customers</option>
                  {uniqueCompanies.map(company => (
                    <option key={company} value={company}>{company}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Locations</option>
                  {uniqueLocations.map(location => (
                    <option key={location} value={location}>{location}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Last Contact From</label>
                <input
                  type="date"
                  value={dateFromFilter}
                  onChange={(e) => setDateFromFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Last Contact To</label>
                <input
                  type="date"
                  value={dateToFilter}
                  onChange={(e) => setDateToFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Button
                  onClick={() => setShowSaveFilterDialog(true)}
                >
                  <Save />
                  <span>Save Filter</span>
                </Button>
                {savedFilters.length > 0 && (
                  <select
                    onChange={(e) => {
                      const filter = savedFilters.find(f => f.id === e.target.value);
                      if (filter) handleLoadFilter(filter);
                    }}
                    className="h-8 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Load Saved Filter...</option>
                    {savedFilters.map(filter => (
                      <option key={filter.id} value={filter.id}>{filter.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <button
                onClick={handleClearFilters}
                className="flex items-center space-x-2 px-3 py-2 text-gray-600 hover:text-gray-800 transition-colors text-sm font-medium"
              >
                <X className="h-4 w-4" />
                <span>Clear All Filters</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Keyboard Shortcuts Info */}
      {selectedContacts.size > 0 && (
        <div className="mb-2 text-sm text-gray-600 flex items-center space-x-3">
          <span className="font-medium">Keyboard Shortcuts:</span>
          <span><kbd className="px-2 py-1 bg-gray-100 border border-gray-300 rounded text-xs">D</kbd> Delete</span>
          <span><kbd className="px-2 py-1 bg-gray-100 border border-gray-300 rounded text-xs">E</kbd> Export</span>
          <span><kbd className="px-2 py-1 bg-gray-100 border border-gray-300 rounded text-xs">V</kbd> View</span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <DataGrid search={false} emptyText={null}>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={selectedContacts.size === filteredContacts.length && filteredContacts.length > 0}
                  onChange={handleSelectAll}
                  className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                />
              </th>
              <th>Name</th>
              <th>Company</th>
              <th>Contact Info</th>
              <th>Position</th>
              <th>Roles</th>
              <th>Status</th>
              <th>Quick Actions</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredContacts.map((contact) => (
              <tr
                key={contact.id}
                className={`hover:bg-gray-50 transition-colors ${
                  selectedContacts.has(contact.id) ? 'bg-blue-50' : ''
                }`}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={selectedContacts.has(contact.id)}
                    onChange={() => handleSelectContact(contact.id)}
                    className="h-4 w-4 text-blue-600 border-gray-300 rounded"
                  />
                </td>
                <td>
                  <div className="flex items-center space-x-3">
                    <div className="h-10 w-10 bg-primary-600 rounded-full flex items-center justify-center flex-shrink-0">
                      <span className="text-white font-semibold">
                        {(contact.firstName ?? '').charAt(0)}{(contact.lastName ?? '').charAt(0)}
                      </span>
                    </div>
                    <div>
                      <div className="font-medium text-gray-900">{contact.firstName} {contact.lastName}</div>
                      {contact.location && (
                        <div className="flex items-center space-x-1 text-xs text-gray-500 mt-0.5">
                          <MapPin className="h-3 w-3" />
                          <span>{contact.location}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <div className="flex items-center space-x-1 text-gray-900">
                    <Building2 className="h-4 w-4 text-gray-400" />
                    <span>{contact.company}</span>
                  </div>
                </td>
                <td>
                  <div className="space-y-1">
                    <div className="flex items-center space-x-1 text-gray-600">
                      <Mail className="h-3 w-3 text-gray-400" />
                      <span className="truncate max-w-[200px]">{contact.email}</span>
                    </div>
                    <div className="flex items-center space-x-1 text-gray-600">
                      <Phone className="h-3 w-3 text-gray-400" />
                      <span>{contact.phone}</span>
                    </div>
                    {contact.lastContactDate && (
                      <div className="flex items-center space-x-1 text-xs text-gray-500">
                        <Clock className="h-3 w-3 text-gray-400" />
                        <span>Last: {dateText(contact.lastContactDate, 'en-IN')}</span>
                      </div>
                    )}
                  </div>
                </td>
                <td>
                  <div className="space-y-1">
                    <div className="font-medium text-gray-900">{contact.position}</div>
                    {contact.department && (
                      <div className="flex items-center space-x-1 text-xs text-gray-500">
                        <Briefcase className="h-3 w-3" />
                        <span>{contact.department}</span>
                      </div>
                    )}
                  </div>
                </td>
                <td>
                  <div className="flex flex-wrap gap-1 max-w-[200px]">
                    {(contact.roles ?? []).length > 0 ? (
                      (contact.roles ?? []).map((roleData, idx) => (
                        <div key={roleData.id} className="relative">
                          <button
                            onClick={() => setShowRoleDropdown(showRoleDropdown === `${contact.id}-${idx}` ? null : `${contact.id}-${idx}`)}
                            className={`px-1.5 py-0.5 text-xs font-semibold rounded border cursor-pointer ${roleColors[roleData.role] ?? 'border-gray-200 bg-gray-100 text-gray-700'}`}
                          >
                            {roleData.role}
                            {roleData.isPrimary && ' *'}
                          </button>
                          {showRoleDropdown === `${contact.id}-${idx}` && (
                            <div className="absolute z-10 mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-xl">
                              <div className="py-1">
                                {roleNames.map(role => (
                                  <button
                                    key={role}
                                    onClick={() => handleUpdateRole(contact.id, roleData.id, role)}
                                    className="w-full text-left px-4 py-2 text-gray-700 hover:bg-gray-100"
                                  >
                                    {role}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <span className="text-xs text-gray-400">No role</span>
                    )}
                    <button
                      onClick={() => setShowAddRoleDialog(contact.id)}
                      className="px-1.5 py-0.5 text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 transition-colors"
                    >
                      + Add
                    </button>
                  </div>
                </td>
                <td>
                  <div className="space-y-1">
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[contact.status]}`}>
                      {(contact.status ?? '').charAt(0).toUpperCase() + (contact.status ?? '').slice(1)}
                    </span>
                    <div>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${typeColors[contact.type]}`}>
                        {(contact.type ?? '').charAt(0).toUpperCase() + (contact.type ?? '').slice(1)}
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <div className="flex items-center space-x-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => window.location.href = `tel:${contact.phone}`}
                      className="h-7 w-7"
                      title="Call"
                    >
                      <Phone />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => window.location.href = `mailto:${contact.email}`}
                      className="h-7 w-7"
                      title="Email"
                    >
                      <Mail />
                    </Button>
                    {contact.linkedIn && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openUrl(contact.linkedIn, '_blank')}
                        className="h-7 w-7"
                        title="LinkedIn"
                      >
                        <Linkedin />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {/* Schedule meeting */}}
                      className="h-7 w-7"
                      title="Schedule Meeting"
                    >
                      <Calendar />
                    </Button>
                  </div>
                </td>
                <td>
                  <div className="flex items-center space-x-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewContact(contact)}
                    >
                      <Eye />
                      <span>View</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => router.push(`/crm/contacts/edit/${contact.id}`)}
                    >
                      <Edit />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteContact(contact)}
                      className="text-red-700"
                    >
                      <Trash2 />
                      <span>Delete</span>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>

        {/* Pagination */}
      </div>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={confirmDelete}
        title="Delete Contact"
        message={`Are you sure you want to delete ${contactToDelete?.firstName} ${contactToDelete?.lastName}? This action cannot be undone.`}
        confirmLabel="Delete Contact"
        variant="danger"
        impactAnalysis={deleteImpact}
      />

      {/* Bulk Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showBulkDeleteDialog}
        onClose={() => setShowBulkDeleteDialog(false)}
        onConfirm={confirmBulkDelete}
        title="Delete Multiple Contacts"
        message={`Are you sure you want to delete ${selectedContacts.size} contact${selectedContacts.size > 1 ? 's' : ''}? This action cannot be undone. Logged activities are kept.`}
        confirmLabel="Delete Contacts"
        variant="danger"
        impactAnalysis={deleteImpact}
      />

      {/* Save Filter Dialog */}
      {showSaveFilterDialog && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-3 w-full max-w-md">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Save Filter</h3>
            <input
              type="text"
              placeholder="Filter name..."
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              className="h-8 w-full mb-2 rounded border border-gray-300 px-2 text-sm"
            />
            <div className="flex items-center justify-end space-x-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowSaveFilterDialog(false);
                  setFilterName('');
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveFilter}
              >
                Save Filter
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Import Dialog */}
      {showImportDialog && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-3 w-full max-w-lg">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Import Contacts</h3>
              <button
                onClick={() => setShowImportDialog(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center hover:border-blue-400 transition-colors cursor-pointer">
                <Upload className="h-5 w-5 text-gray-400 mb-2" />
                <p className="text-sm text-gray-600 mb-2">
                  Drop your CSV or Excel file here, or click to browse
                </p>
                <p className="text-xs text-gray-500">
                  Supports CSV, XLSX, and vCard formats
                </p>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <h4 className="text-sm font-medium text-blue-900 mb-2">Required Fields:</h4>
                <ul className="text-xs text-blue-700 space-y-1">
                  <li>• First Name, Last Name</li>
                  <li>• Email or Phone (at least one)</li>
                  <li>• Company</li>
                </ul>
              </div>
              <div className="flex items-center justify-end space-x-2">
                <Button
                  variant="outline"
                  onClick={() => setShowImportDialog(false)}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => {
                    setShowImportDialog(false);
                    addToast({
                      title: 'Import Started',
                      message: 'Processing your file...',
                      variant: 'info'
                    });
                  }}
                >
                  Start Import
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add to List Dialog */}
      {showAddToListDialog && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-3 w-full max-w-md">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Add to List</h3>
              <button
                onClick={() => setShowAddToListDialog(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-2">
              Add {selectedContacts.size} selected contact{selectedContacts.size > 1 ? 's' : ''} to a list
            </p>
            <div className="space-y-2 mb-2 max-h-64 overflow-y-auto">
              {listsLoading ? (
                <div className="animate-pulse space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-14 bg-gray-100 rounded-lg" />
                  ))}
                </div>
              ) : contactLists.length === 0 ? (
                <EmptyState
                  icon={List}
                  size="sm"
                  title="No contact lists yet"
                  description="Create your first list to organise these contacts."
                />
              ) : (
                contactLists.map(list => (
                  <button
                    key={list.id}
                    onClick={() => handleAddSelectedToList(list)}
                    className="w-full text-left p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-gray-900">{list.name}</div>
                        {list.description && (
                          <div className="text-sm text-gray-500">{list.description}</div>
                        )}
                      </div>
                      <div className="text-sm text-gray-500">{list.contactCount} contacts</div>
                    </div>
                  </button>
                ))
              )}
            </div>
            {showCreateListForm ? (
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  placeholder="New list name..."
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                />
                <Button
                  onClick={handleCreateList}
                >
                  Create
                </Button>
                <Button
                  variant="outline"
                  onClick={() => { setShowCreateListForm(false); setNewListName(''); }}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                onClick={() => setShowCreateListForm(true)}
                className="w-full"
              >
                <Plus />
                <span>Create New List</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Add Role Dialog */}
      {showAddRoleDialog && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-3 w-full max-w-md">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Add Role</h3>
              <button
                onClick={() => setShowAddRoleDialog(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select
                  value={newRoleData.role}
                  onChange={(e) => setNewRoleData({ ...newRoleData, role: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {roleNames.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <ListSelect list="department"
                  value={newRoleData.department}
                  onChange={(e) => setNewRoleData({ ...newRoleData, department: e.target.value as Department })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div className="flex items-center justify-end space-x-2">
                <Button
                  variant="outline"
                  onClick={() => setShowAddRoleDialog(null)}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => showAddRoleDialog && handleAddRole(showAddRoleDialog)}
                >
                  Add Role
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
