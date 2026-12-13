import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { monitorsApi } from '../api/endpoints.js';
import { MonitorForm } from '../components/monitors/MonitorForm.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ErrorAlert } from '../components/ui/ErrorAlert.jsx';
import { PageLoader } from '../components/ui/Spinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';

export function EditMonitorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const { data, loading, error, refetch } = useApi(
    ({ signal }) => monitorsApi.get(id, { signal }),
    [id]
  );

  if (loading && !data) {
    return <PageLoader label="Loading monitor configuration..." />;
  }

  if (error) {
    return <ErrorAlert message={error} onRetry={refetch} />;
  }

  const monitor = data?.monitor;

  async function handleSubmit(payload) {
    setSubmitError('');
    setSubmitting(true);
    try {
      await monitorsApi.update(id, payload);
      addToast('Monitor updated', 'success');
      navigate(`/monitors/${id}`);
    } catch (err) {
      setSubmitError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link
          to={`/monitors/${id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Monitor
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Edit Monitor</h1>
        <p className="text-sm text-slate-500">{monitor?.name}</p>
      </div>

      <Card>
        {monitor && (
          <MonitorForm
            initialValues={monitor}
            isEdit
            submitting={submitting}
            error={submitError}
            onSubmit={handleSubmit}
            onCancel={() => navigate(`/monitors/${id}`)}
          />
        )}
      </Card>
    </div>
  );
}
