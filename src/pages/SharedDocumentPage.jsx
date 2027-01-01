import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api/client';
import { Logo, Button, Skeleton } from '../components/ui';
import { timeAgo } from '../utils/format';

export default function SharedDocumentPage() {
  const { shareToken } = useParams();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/documents/shared/${shareToken}`)
      .then((res) => setDoc(res.data.data.document))
      .catch((err) => setError(getErrorMessage(err, 'This shared link is unavailable.')))
      .finally(() => setLoading(false));
  }, [shareToken]);

  return (
    <div className="min-h-screen bg-app text-ink">
      <header className="h-14 border-b border-line bg-surface px-5 flex items-center justify-between">
        <Link to="/"><Logo size="sm" /></Link>
        <Link to="/login"><Button variant="secondary" size="sm">Sign in</Button></Link>
      </header>
      <main className="max-w-3xl mx-auto px-5 py-10">
        {loading ? (
          <Skeleton className="h-96" />
        ) : error ? (
          <div className="surface-card p-10 text-center space-y-3">
            <h1 className="text-lg font-bold text-ink">Document unavailable</h1>
            <p className="text-sm text-ink-muted">{error}</p>
          </div>
        ) : (
          <article className="surface-card p-8 sm:p-10 space-y-6">
            <div className="border-b border-line pb-5">
              <p className="text-xs font-semibold text-brand uppercase tracking-wider">
                {doc.workspace?.name} · Read-only shared link
              </p>
              <h1 className="font-display text-3xl font-bold text-ink mt-1">{doc.title}</h1>
              <p className="text-xs text-ink-muted mt-2">
                By {doc.author?.name} · v{doc.version} · updated {timeAgo(doc.updatedAt)}
              </p>
            </div>
            <div
              className="syncspace-editor"
              dangerouslySetInnerHTML={{
                __html: `<div class="ProseMirror">${doc.content || '<p></p>'}</div>`,
              }}
            />
          </article>
        )}
      </main>
    </div>
  );
}
