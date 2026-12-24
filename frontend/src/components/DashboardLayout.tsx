'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, Menu, Palette, User } from 'lucide-react';
import Breadcrumbs from '@/components/Breadcrumbs';
import MegaMenu from '@/components/MegaMenu';
import Sidebar from '@/components/Sidebar';
import CompanySwitcher from '@/components/layout/CompanySwitcher';
import PalettePicker from '@/components/layout/PalettePicker';
import SignOutButton from '@/components/layout/SignOutButton';
import { useCompanyBranding } from '@/components/layout/useCompanyBranding';
import { companyCurrency } from '@/lib/currency';
import NotificationCenter from '@/components/notifications/NotificationCenter';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/context/AuthContext';
import { useUserPreferenceOptional } from '@/contexts/UserPreferenceContext';
import { pageLabel } from '@/lib/page-label';
import { AttachmentsService } from '@/services/attachments.service';
import PageSearch from './PageSearch';

interface DashboardLayoutProps {
  children: React.ReactNode;
  /** Kept for callers; the breadcrumb and each page's heading name the page. */
  pageTitle?: string;
}

const MEGA_MENU_ITEMS = [
  { id: 'sales', name: 'Sales & marketing' },
  { id: 'operations', name: 'Operations' },
  { id: 'projects', name: 'Projects' },
  { id: 'admin', name: 'Admin & support' },
];

const ICON_BUTTON =
  'inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded text-gray-600 hover:bg-gray-100 hover:text-gray-900';

/** The frame around every signed-in page: side menu, header, breadcrumb, content. */
export default function DashboardLayout({ children }: DashboardLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const branding = useCompanyBranding();
  const collapsedByDefault = useUserPreferenceOptional()?.preferences.sidebarCollapsed ?? false;
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggledByHand = useRef(false);
  const [activeMegaMenu, setActiveMegaMenu] = useState<string | null>(null);

  // On a phone the menu covers the page, so it starts closed there.
  useEffect(() => {
    if (toggledByHand.current) return;
    setSidebarOpen(!collapsedByDefault && window.innerWidth >= 1024);
  }, [collapsedByDefault]);

  useEffect(() => setActiveMegaMenu(null), [pathname]);

  const toggleSidebar = () => {
    toggledByHand.current = true;
    setSidebarOpen((open) => !open);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar isOpen={sidebarOpen} onToggle={toggleSidebar} />

      <div
        className={`flex min-w-0 flex-1 flex-col overflow-hidden transition-[padding] duration-200 ${
          sidebarOpen ? 'lg:pl-60' : 'lg:pl-14'
        }`}
      >
        <header className="relative z-40 flex-shrink-0 border-b border-gray-200 bg-white">
          <div className="flex h-12 items-center gap-2 px-3">
            <button type="button" onClick={toggleSidebar} aria-label="Open menu" className={`${ICON_BUTTON} lg:hidden`}>
              <Menu className="h-5 w-5" />
            </button>
            {branding?.showLogoInHeader && branding.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={AttachmentsService.resolveUrl(branding.logo)}
                alt={branding.companyName ?? 'Company logo'}
                className="max-h-8 max-w-[140px] object-contain"
              />
            ) : (
              <Image src="/optiforge-wordmark.png" alt="OptiForge" width={55} height={32} className="lg:hidden" />
            )}

            <nav aria-label="Modules" className="hidden items-center xl:flex">
              {MEGA_MENU_ITEMS.map((item) => {
                const open = activeMegaMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-expanded={open}
                    onClick={() => setActiveMegaMenu(open ? null : item.id)}
                    className={`flex h-8 items-center gap-1 whitespace-nowrap rounded px-2.5 text-sm ${
                      open ? 'bg-primary-50 text-primary-800' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {item.name}
                    <ChevronDown className={`h-3.5 w-3.5 text-gray-400 ${open ? 'rotate-180' : ''}`} />
                  </button>
                );
              })}
            </nav>

            <div className="ml-auto hidden min-w-[8rem] max-w-xs flex-1 md:flex">
              <PageSearch />
            </div>

            <div className="ml-auto flex flex-shrink-0 items-center gap-1 md:ml-0">
              {/* System admins: company being worked in */}
              <CompanySwitcher />
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" title="Colours" aria-label="Colours" className={ICON_BUTTON}>
                    <Palette className="h-[18px] w-[18px]" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-72">
                  <p className="px-2 pb-1.5 pt-1 text-xs font-medium text-gray-500">Colours</p>
                  <PalettePicker />
                  <Link
                    href="/settings/appearance"
                    className="mt-1 block border-t border-gray-100 px-2 pb-1 pt-2 text-xs text-primary-700 hover:underline"
                  >
                    More display settings
                  </Link>
                </PopoverContent>
              </Popover>
              <NotificationCenter />
              <button
                type="button"
                onClick={() => router.push('/profile')}
                title="My profile"
                className="flex h-8 items-center gap-2 rounded px-1.5 text-sm text-gray-700 hover:bg-gray-100"
              >
                <User className="h-[18px] w-[18px]" />
                <span className="hidden max-w-[10rem] truncate 2xl:block">
                  {user?.fullName || user?.username || 'My profile'}
                </span>
              </button>
              <SignOutButton />
            </div>
          </div>

          {activeMegaMenu && <MegaMenu activeMenu={activeMegaMenu} onClose={() => setActiveMegaMenu(null)} />}
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="of-page">
            <div className="px-3 pt-2">
              <Breadcrumbs />
              <h1 className="of-page-title mt-0.5 text-xl font-semibold text-gray-900">{pageLabel(pathname)}</h1>
            </div>
            <div key={companyCurrency()} className="of-page-body">{children}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
