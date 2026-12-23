'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { menuItems } from '@/components/Sidebar';
import { useAuth } from '@/context/AuthContext';
import { searchPages } from '@/lib/menu-search';

/** Header search: finds a page by its menu name and opens it. */
export default function PageSearch() {
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const hits = useMemo(() => {
    const seesAll =
      !user ||
      user.isSystemAdmin ||
      user.username?.toLowerCase() === 'admin' ||
      user.permissions?.includes('SUPER_ADMIN');
    return searchPages(menuItems, query, (permission) => !permission || seesAll || hasPermission(permission));
  }, [query, user, hasPermission]);

  const go = (href: string) => {
    setQuery('');
    setOpen(false);
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' && hits.length) {
      e.preventDefault();
      setActive((i) => (i + 1) % hits.length);
    } else if (e.key === 'ArrowUp' && hits.length) {
      e.preventDefault();
      setActive((i) => (i - 1 + hits.length) % hits.length);
    } else if (e.key === 'Enter' && hits[active]) {
      e.preventDefault();
      go(hits[active].href);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative w-full">
      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
      <input
        type="text"
        role="combobox"
        aria-label="Find a page"
        aria-expanded={open && hits.length > 0}
        aria-controls="page-search-results"
        placeholder="Find a page..."
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {open && query.trim() !== '' && (
        <ul
          id="page-search-results"
          role="listbox"
          className="absolute right-0 top-full mt-1 w-full min-w-[20rem] max-h-96 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg z-50"
        >
          {hits.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">No page matches this.</li>}
          {hits.map((hit, i) => (
            <li
              key={hit.href}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                go(hit.href);
              }}
              className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
            >
              <p className="text-sm font-medium text-gray-900">{hit.name}</p>
              {hit.path && <p className="text-xs text-gray-500">{hit.path}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
