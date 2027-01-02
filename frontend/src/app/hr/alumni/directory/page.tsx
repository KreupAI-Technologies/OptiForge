'use client';

import { cn } from '@/lib/utils';
import { Button, buttonVariants, cardLink } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { Search, MapPin, Briefcase, Calendar, Mail, Phone, Linkedin, Award, Building2, Users, TrendingUp, Download, Filter, X, Eye, MessageCircle, UserCheck, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { exportToCsv } from '@/lib/export';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { EmptyState } from '@/components/ui/EmptyState';

interface AlumniMember {
  id: string;
  employeeCode: string;
  name: string;
  designation: string;
  department: string;
  joinDate: string;
  exitDate: string;
  tenure: string;
  currentCompany: string;
  currentDesignation: string;
  location: string;
  email: string;
  phone: string;
  linkedinUrl?: string;
  achievements: string[];
  industryExpertise: string[];
  willingToMentor: boolean;
  availableForRehire: boolean;
  status: 'active' | 'inactive';
  lastContactDate?: string;
  reasonForLeaving: 'career_growth' | 'higher_studies' | 'relocation' | 'personal' | 'retirement' | 'other';
}

export default function Page() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('all');
  const [selectedLocation, setSelectedLocation] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [selectedMember, setSelectedMember] = useState<AlumniMember | null>(null);
  const [rows, setRows] = useState<AlumniMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await HrSelfServiceService.getAlumni({ kind: 'member' });
        const mapped: AlumniMember[] = raw.map((r) => ({
          id: r.id,
          employeeCode: r.employeeCode ?? '',
          name: r.name ?? '',
          designation: r.designation ?? '',
          department: r.department ?? '',
          joinDate: r.joinDate ?? '',
          exitDate: r.exitDate ?? '',
          tenure: r.tenure ?? '',
          currentCompany: r.currentCompany ?? '',
          currentDesignation: r.currentDesignation ?? '',
          location: r.location ?? '',
          email: r.email ?? '',
          phone: r.phone ?? '',
          linkedinUrl: r.linkedinUrl ?? undefined,
          achievements: r.achievements ?? [],
          industryExpertise: r.industryExpertise ?? [],
          willingToMentor: r.willingToMentor ?? false,
          availableForRehire: r.availableForRehire ?? false,
          status: (r.status as AlumniMember['status']) ?? 'active',
          lastContactDate: r.lastContactDate ?? undefined,
          reasonForLeaving: (r.reasonForLeaving as AlumniMember['reasonForLeaving']) ?? 'other',
        }));
        if (!cancelled) setRows(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load alumni directory');
          setRows([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Filter alumni
  const filteredAlumni = useMemo(() => {
    return rows.filter(member => {
      const matchesSearch =
        (member.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (member.designation ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (member.currentCompany ?? '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDept = selectedDepartment === 'all' || member.department === selectedDepartment;
      const matchesLocation = selectedLocation === 'all' || member.location.includes(selectedLocation);
      const matchesStatus = selectedStatus === 'all' || member.status === selectedStatus;

      return matchesSearch && matchesDept && matchesLocation && matchesStatus;
    });
  }, [rows, searchQuery, selectedDepartment, selectedLocation, selectedStatus]);

  // Stats
  const stats = useMemo(() => ({
    total: rows.length,
    activeMentors: rows.filter(m => m.willingToMentor).length,
    rehireEligible: rows.filter(m => m.availableForRehire).length,
    avgTenure: rows.length
      ? (rows.reduce((sum, m) => {
          const years = parseFloat((m.tenure ?? '').split(' ')[0]);
          return sum + (Number.isFinite(years) ? years : 0);
        }, 0) / (rows.length || 1)).toFixed(1)
      : '0.0'
  }), [rows]);

  const departments = ['all', ...Array.from(new Set(rows.map(m => m.department)))];
  const locations = ['all', ...Array.from(new Set(rows.map(m => m.location).filter(Boolean))).sort()];

  const handleViewProfile = (member: AlumniMember) => {
    setSelectedMember(member);
    setShowProfileModal(true);
  };

  const handleExport = () => {
    exportToCsv('alumni-directory', filteredAlumni as unknown as Record<string, unknown>[]);
    toast({
      title: "Exporting Alumni Directory",
      description: `Exporting ${filteredAlumni.length} alumni records to Excel...`
    });
  };

  // Alumni are reached by email from the user's own mail client; nothing is
  // sent on their behalf.
  const mailMember = (member: AlumniMember, subject: string) => {
    if (!member.email) {
      toast({ title: 'No email address', description: `${member.name} has no email address on record.` });
      return;
    }
    window.location.href = `mailto:${member.email}?subject=${encodeURIComponent(subject)}`;
  };

  const handleSendMessage = (member: AlumniMember) => mailMember(member, 'Hello from your former colleagues');

  const handleRequestMentorship = (member: AlumniMember) => mailMember(member, 'Mentorship request');

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Alumni Directory</h1>
        <p className="text-sm text-gray-600 mt-1">Connect with our former employees and industry experts</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading alumni directory…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Alumni</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Mentors</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activeMentors}</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Rehire Eligible</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.rehireEligible}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Tenure</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgTenure} yrs</p>
            </div>
            <Calendar className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name, designation, or company..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter />
            Filters
          </Button>
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-3 pt-3 border-t border-gray-200">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {departments.map(dept => (
                  <option key={dept} value={dept}>{dept === 'all' ? 'All Departments' : dept}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {locations.map(loc => (
                  <option key={loc} value={loc}>{loc === 'all' ? 'All Locations' : loc}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Alumni Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredAlumni.map(member => (
          <div key={member.id} className="bg-white rounded-lg border border-gray-200">
            <div className="p-3">
              {/* Header with Name and Status */}
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{member.name}</h3>
                  <p className="text-sm text-gray-600">{member.employeeCode} • Worked {member.tenure}</p>
                </div>
                <div className="flex gap-2">
                  {member.willingToMentor && (
                    <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs font-semibold rounded">
                      Mentor
                    </span>
                  )}
                  {member.availableForRehire && (
                    <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-xs font-semibold rounded">
                      Rehire
                    </span>
                  )}
                </div>
              </div>

              {/* Previous Role */}
              <div className="bg-gray-50 rounded-lg p-3 mb-2">
                <p className="text-xs text-gray-500 font-medium mb-1">Previous Role</p>
                <p className="text-sm font-semibold text-gray-900">{member.designation}</p>
                <p className="text-xs text-gray-600">{member.department} • {member.joinDate} to {member.exitDate}</p>
              </div>

              {/* Current Role */}
              <div className="mb-2">
                <div className="flex items-start gap-2 mb-2">
                  <Building2 className="h-4 w-4 text-gray-400 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{member.currentDesignation}</p>
                    <p className="text-sm text-gray-600">{member.currentCompany}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <MapPin className="h-4 w-4 text-gray-400" />
                  {member.location}
                </div>
              </div>

              {/* Expertise Tags */}
              {(member.industryExpertise ?? []).length > 0 && (
                <div className="mb-2">
                  <p className="text-xs text-gray-500 font-medium mb-2">Expertise</p>
                  <div className="flex flex-wrap gap-2">
                    {(member.industryExpertise ?? []).map((skill, idx) => (
                      <span key={idx} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 text-xs rounded">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Contact Actions */}
              <div className="space-y-2 pt-3 border-t border-gray-200">
                <Button
                  onClick={() => handleViewProfile(member)}
                  className="w-full"
                >
                  <Eye />
                  View Full Profile
                </Button>
                <div className="flex gap-2">
                  <a
                    href={`mailto:${member.email}`}
                    className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
                  >
                    <Mail />
                    Email
                  </a>
                  <a
                    href={`tel:${member.phone}`}
                    className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
                  >
                    <Phone />
                    Call
                  </a>
                  {member.linkedinUrl && (
                    <a
                      href={member.linkedinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(buttonVariants({ variant: 'ghost' }), 'flex-1')}
                    >
                      <Linkedin />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredAlumni.length === 0 && !isLoading && (
        <EmptyState
          icon={Users}
          title={rows.length === 0 ? 'No alumni yet' : 'No alumni found'}
          description={rows.length === 0 ? 'Alumni records will appear here once added.' : 'Try adjusting your search or filters.'}
        />
      )}

      {/* View Profile Modal */}
      {showProfileModal && selectedMember && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg z-10 bg-white border-b border-gray-200 text-gray-900">
              <div className="flex items-center gap-3">
                <UserCheck className="h-4 w-4" />
                <h2 className="text-base font-semibold">Alumni Profile</h2>
              </div>
              <button onClick={() => setShowProfileModal(false)} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3">
              {/* Profile Header */}
              <div className="mb-2 flex items-start justify-between">
                <div className="flex items-start gap-2">
                  <div className="h-24 w-24 rounded-full flex items-center justify-center text-xl font-semibold bg-primary-100 text-gray-900">
                    {(selectedMember.name ?? '').split(' ').map(n => n[0]).join('')}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-1">{selectedMember.name}</h3>
                    <p className="text-gray-600">{selectedMember.currentDesignation}</p>
                    <p className="text-gray-600 font-semibold">{selectedMember.currentCompany}</p>
                    <p className="text-sm text-gray-500 mt-1">Employee Code: {selectedMember.employeeCode}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {selectedMember.willingToMentor && (
                    <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs font-semibold rounded flex items-center gap-1">
                      <Award className="h-4 w-4" />
                      Mentor Available
                    </span>
                  )}
                  {selectedMember.availableForRehire && (
                    <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-xs font-semibold rounded">
                      Rehire Eligible
                    </span>
                  )}
                </div>
              </div>

              {/* Quick Contact */}
              <div className="mb-2 grid grid-cols-1 md:grid-cols-3 gap-2">
                <a
                  href={`mailto:${selectedMember.email}`}
                  className={cn(cardLink, 'flex items-center gap-2')}
                >
                  <Mail />
                  <div>
                    <p className="text-xs text-gray-500">Email</p>
                    <p className="text-sm font-medium text-gray-900">{selectedMember.email}</p>
                  </div>
                </a>
                <a
                  href={`tel:${selectedMember.phone}`}
                  className={cn(cardLink, 'flex items-center gap-2')}
                >
                  <Phone />
                  <div>
                    <p className="text-xs text-gray-500">Phone</p>
                    <p className="text-sm font-medium text-gray-900">{selectedMember.phone}</p>
                  </div>
                </a>
                {selectedMember.linkedinUrl && (
                  <a
                    href={selectedMember.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(cardLink, 'flex items-center gap-2')}
                  >
                    <Linkedin />
                    <div>
                      <p className="text-xs text-blue-600">LinkedIn</p>
                      <p className="text-sm font-medium text-blue-900">View Profile</p>
                    </div>
                  </a>
                )}
              </div>

              {/* Two Column Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
                {/* Previous Role at Company */}
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-gray-600" />
                    Previous Role with Us
                  </h4>
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs text-gray-500">Designation</p>
                      <p className="font-medium text-gray-900">{selectedMember.designation}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Department</p>
                      <p className="font-medium text-gray-900">{selectedMember.department}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <p className="text-xs text-gray-500">Join Date</p>
                        <p className="font-medium text-gray-900">
                          {dateText(selectedMember.joinDate, 'en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Exit Date</p>
                        <p className="font-medium text-gray-900">
                          {dateText(selectedMember.exitDate, 'en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Tenure</p>
                      <p className="font-medium text-green-700">{selectedMember.tenure}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Reason for Leaving</p>
                      <p className="font-medium text-gray-900 capitalize">{(selectedMember.reasonForLeaving ?? '').replace('_', ' ')}</p>
                    </div>
                  </div>
                </div>

                {/* Current Role */}
                <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                  <h4 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-600" />
                    Current Role
                  </h4>
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs text-blue-600">Designation</p>
                      <p className="font-medium text-blue-900">{selectedMember.currentDesignation}</p>
                    </div>
                    <div>
                      <p className="text-xs text-blue-600">Company</p>
                      <p className="font-medium text-blue-900">{selectedMember.currentCompany}</p>
                    </div>
                    <div>
                      <p className="text-xs text-blue-600">Location</p>
                      <p className="font-medium text-blue-900 flex items-center gap-1">
                        <MapPin className="h-4 w-4" />
                        {selectedMember.location}
                      </p>
                    </div>
                    {selectedMember.lastContactDate && (
                      <div>
                        <p className="text-xs text-blue-600">Last Contact</p>
                        <p className="font-medium text-blue-900">
                          {dateText(selectedMember.lastContactDate, 'en-IN', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                          })}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Achievements */}
              {(selectedMember.achievements ?? []).length > 0 && (
                <div className="mb-2 bg-green-50 rounded-lg p-3 border border-green-200">
                  <h4 className="font-semibold text-green-900 mb-2 flex items-center gap-2">
                    <Award className="h-4 w-4 text-green-600" />
                    Key Achievements
                  </h4>
                  <ul className="space-y-2">
                    {(selectedMember.achievements ?? []).map((achievement, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-green-800">
                        <span className="text-green-600 mt-0.5">✓</span>
                        {achievement}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Industry Expertise */}
              {(selectedMember.industryExpertise ?? []).length > 0 && (
                <div className="mb-2">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-gray-600" />
                    Industry Expertise & Skills
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {(selectedMember.industryExpertise ?? []).map((skill, idx) => (
                      <span key={idx} className="px-3 py-2 bg-blue-100 text-blue-700 text-sm font-medium rounded-lg">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 pt-3 border-t border-gray-200">
                {selectedMember.willingToMentor && (
                  <Button
                    onClick={() => handleRequestMentorship(selectedMember)}
                    className="flex-1"
                  >
                    <UserCheck />
                    Request Mentorship
                  </Button>
                )}
                <Button
                  onClick={() => handleSendMessage(selectedMember)}
                  className="flex-1"
                >
                  <MessageCircle />
                  Send Message
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setShowProfileModal(false)}
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
