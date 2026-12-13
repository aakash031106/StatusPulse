import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getApiErrorMessage } from '../api/client.js';
import { monitorsApi } from '../api/endpoints.js';
import { MonitorForm } from '../components/monitors/MonitorForm.jsx';
import { Card } from '../components/ui/Card.jsx';
import { useToast } from '../context/ToastContext.jsx';

export function CreateMonitorPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(payload) {
    setError('');
    setSubmitting(true);
    try {
      const res = await monitorsApi.create(payload);
      addToast('Monitor created successfully', 'success');
      navigate(`/monitors/${res.monitor.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link
          to="/monitors"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Monitors
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Create Monitor</h1>
        <p className="text-sm text-slate-500">
          Register an HTTP or HTTPS endpoint for continuous availability checks
        </p>
      </div>

      <Card>
        <MonitorForm
          submitting={submitting}
          error={error}
          onSubmit={handleSubmit}
          onCancel={() => navigate('/monitors')}
        />
      </Card>
    </div>
  );
}
