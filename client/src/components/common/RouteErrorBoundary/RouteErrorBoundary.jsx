import { useEffect } from 'react';
import { useRouteError, useNavigate } from 'react-router-dom';
import { AlertTriangle, RotateCcw, MessageSquare, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ROUTES } from '@/constants/routes';
import styles from './RouteErrorBoundary.module.scss';

export function RouteErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();

  const errorMessage =
    error?.statusText ||
    error?.message ||
    (typeof error === 'string' ? error : 'An unexpected error occurred while loading this view.');

  const isChunkError =
    typeof errorMessage === 'string' &&
    (errorMessage.includes('dynamically imported module') ||
      errorMessage.includes('Failed to fetch dynamically imported') ||
      errorMessage.includes('Loading chunk') ||
      errorMessage.includes('error loading dynamically imported'));

  // Auto-reload once if a chunk hash mismatch occurs after a new production deployment
  useEffect(() => {
    if (isChunkError) {
      const reloadKey = 'nexai_route_chunk_reload';
      const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
      if (Date.now() - lastReload > 12000) {
        sessionStorage.setItem(reloadKey, String(Date.now()));
        window.location.reload();
      }
    }
  }, [isChunkError]);

  return (
    <div className={styles.container} role="alert">
      <div className={styles.card}>
        <div className={styles.iconWrapper}>
          {isChunkError ? (
            <Sparkles size={36} className={styles.alertIcon} />
          ) : (
            <AlertTriangle size={36} className={styles.alertIcon} />
          )}
        </div>
        <h1 className={styles.title}>
          {isChunkError ? 'New Update Available' : 'Something went wrong'}
        </h1>
        <p className={styles.subtitle}>
          {isChunkError
            ? 'A new version of NexAI was just deployed. Please reload to load the latest application assets.'
            : 'The application encountered an unexpected error while rendering this page.'}
        </p>
        <div className={styles.errorBox}>
          <code>{errorMessage}</code>
        </div>
        <div className={styles.actions}>
          <Button
            variant="primary"
            size="md"
            leftIcon={<RotateCcw size={15} />}
            onClick={() => window.location.reload()}
          >
            {isChunkError ? 'Update & Reload' : 'Reload Page'}
          </Button>
          {!isChunkError && (
            <Button
              variant="secondary"
              size="md"
              leftIcon={<MessageSquare size={15} />}
              onClick={() => navigate(ROUTES.CHAT)}
            >
              Return to Chat
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
