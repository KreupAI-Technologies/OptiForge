'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { dateText } from '@/lib/date-text';
import { buttonVariants } from '@/components/ui/button';
import { DocArticle, DocumentationService } from '@/services/documentation.service';

/** One help article, opened from the documentation list. */
export default function DocumentationArticlePage() {
  const slug = decodeURIComponent(useParams().slug as string);
  const [article, setArticle] = useState<DocArticle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    DocumentationService.getArticleBySlug(slug).then((a) => {
      if (!live) return;
      setArticle(a);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [slug]);

  return (
    <div className="p-3 space-y-2">
      <Link href="/documentation" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <ArrowLeft /> All articles
      </Link>
      {loading ? (
        <p className="text-gray-500">Loading article…</p>
      ) : !article ? (
        <p className="text-gray-700">This article could not be opened. It may have been removed or renamed.</p>
      ) : (
        <article className="bg-white rounded-lg border border-gray-200 p-3 max-w-3xl">
          <h1 className="text-xl font-semibold text-gray-900">{article.title}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {[article.category, article.updated_at && `Updated ${dateText(article.updated_at)}`].filter(Boolean).join(' · ')}
          </p>
          <div className="mt-3 text-gray-800 whitespace-pre-line">{article.body}</div>
        </article>
      )}
    </div>
  );
}
