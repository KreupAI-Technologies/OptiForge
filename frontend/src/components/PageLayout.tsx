import { ReactNode } from 'react';
import * as Icons from 'lucide-react';

interface PageLayoutProps {
  title: string;
  description: string;
  icon: string;
  children?: ReactNode;
}

export default function PageLayout({ title, description, icon, children }: PageLayoutProps) {
  const Icon = (Icons as any)[icon] || Icons.FileQuestion;

  return (
    <div className="w-full h-full px-3 py-6">
      {/* Page Header */}
      <div className="mb-2">
        <div className="flex items-center space-x-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-600 mt-1">{description}</p>
          </div>
        </div>
      </div>

      {/* Page Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 min-h-[600px]">
        {children || (
          <div className="flex items-center justify-center h-full min-h-[500px]">
            <div className="text-center">
              <h2 className="text-base font-semibold text-gray-900 mb-2">{title}</h2>
              <p className="text-gray-600 max-w-md">{description}</p>
              <p className="text-sm text-gray-500 mt-3">This page is under development.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
