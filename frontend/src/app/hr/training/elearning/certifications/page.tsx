'use client';
import { Button, buttonVariants } from '@/components/ui/button';
import { printCurrentView } from '@/lib/export';
import Link from 'next/link';

import React, { useState, useEffect } from 'react';
import { Award, Search, Download, CheckCircle, AlertCircle } from 'lucide-react';
import { dateText } from '@/lib/date-text';
import { HrPagesService } from '@/services/hr-pages.service';

interface Certification {
  id: number | string;
  title: string;
  issuer: string;
  issueDate: string;
  expiryDate: string;
  credentialId: string;
  employee: string;
  image: string;
  skills: string[];
}

export default function CertificationsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await HrPagesService.get('/hr/certifications')) as any[];
        const mapped: Certification[] = (Array.isArray(raw) ? raw : []).map((r) => ({
          id: r.id ?? '',
          title: r.name ?? '',
          issuer: r.issuer ?? '',
          issueDate: r.issueDate ?? '',
          expiryDate: r.expiryDate ?? 'Permanent',
          credentialId: r.credentialId ?? '',
          employee: r.employeeName ?? '',
          image: r.image ?? 'bg-primary-600',
          skills: Array.isArray(r.skills) ? r.skills : [],
        }));
        if (!cancelled) setCertifications(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load certifications');
          setCertifications([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const daysLeft = (c: Certification) =>
    c.expiryDate === 'Permanent' ? Infinity : (new Date(c.expiryDate).getTime() - Date.now()) / 86400000;
  const expired = certifications.filter((c) => daysLeft(c) < 0).length;
  const expiringSoon = certifications.filter((c) => daysLeft(c) >= 0 && daysLeft(c) <= 90).length;

  return (
    <div className="p-3 space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Certifications
          </h1>
          <p className="text-gray-500 mt-1">Credentials recorded for employees, with issue and expiry dates</p>
        </div>
        <div className="flex gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search certificates..."
              className="h-8 pl-8 w-full sm:w-64 rounded border border-gray-300 px-2 text-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading certifications…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
          <div className="flex items-center gap-2">
            <div>
              <p className="text-gray-600 text-sm font-medium">Total Certifications</p>
              <h2 className="text-base font-semibold">{certifications.length}</h2>
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200 flex items-center gap-2">
          <div>
            <p className="text-gray-500 text-sm font-medium">Active Credentials</p>
            <h2 className="text-base font-semibold text-gray-900">{certifications.length - expired}</h2>
          </div>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200 flex items-center gap-2">
          <div>
            <p className="text-gray-500 text-sm font-medium">Expiring in 90 days</p>
            <h2 className="text-base font-semibold text-gray-900">{expiringSoon}</h2>
          </div>
        </div>
      </div>

      {/* Certificates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2">
        {certifications.filter((c) => !searchTerm || `${c.title} ${c.issuer} ${c.employee}`.toLowerCase().includes(searchTerm.toLowerCase())).map((cert) => (
          <div key={cert.id} className="bg-white rounded-lg border border-gray-200 flex flex-col overflow-hidden group">
            <div className={`h-32 ${cert.image} relative p-3 flex flex-col justify-between`}>
              <div className="flex justify-between items-start">
                <div className="flex-shrink-0 text-gray-400">
                  <Award className="h-4 w-4" />
                </div>
                <div className="px-2 py-1 bg-white/20 rounded text-xs font-medium text-white">
                  {cert.expiryDate === 'Permanent' ? 'No expiry' : `Valid until ${dateText(cert.expiryDate)}`}
                </div>
              </div>
              <div className="absolute -bottom-6 right-6 w-12 h-12 bg-white rounded-full flex items-center justify-center border-4 border-white">
                <CheckCircle className="w-4 h-4 text-green-500" />
              </div>
            </div>

            <div className="p-3 pt-3 flex-1 flex flex-col">
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-gray-900 mb-1 group-hover:text-purple-600 transition-colors">{cert.title}</h3>
                <p className="text-sm text-gray-500 font-medium mb-2">{cert.issuer}</p>

                <div className="space-y-2 text-sm text-gray-600 mb-2">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Issued</span>
                    <span className="font-medium">{cert.issueDate ? dateText(cert.issueDate) : '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Employee</span>
                    <span className="font-medium">{cert.employee}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-2">
                  {(cert.skills ?? []).map((skill, index) => (
                    <span key={index} className="px-2 py-1 bg-gray-50 text-gray-600 text-xs rounded-md border border-gray-100">
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-gray-100">
                <Button variant="outline" type="button" onClick={() => printCurrentView()} className="flex-1">
                  <Download />
                  PDF
                </Button>
              </div>
            </div>
          </div>
        ))}

        {/* Add New Placeholder/Promo */}
        <div className="bg-gray-50 rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center p-3 text-center hover:bg-gray-100 transition-colors cursor-pointer group">
          <div className="flex-shrink-0 text-gray-400">
            <Award className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Detailed Certification?</h3>
          <p className="text-sm text-gray-500 max-w-xs mb-2">
            Upload an external certification to add it to your employee profile.
          </p>
          <Link href="/hr/training/skills/certifications" className={buttonVariants({ variant: 'outline' })}>
            Upload Certificate
          </Link>
        </div>
      </div>
    </div>
  );
}
