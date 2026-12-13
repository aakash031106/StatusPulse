import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

export function MonitorForm({
  initialValues = null,
  isEdit = false,
  submitting = false,
  error = null,
  onSubmit,
  onCancel,
}) {
  const [name, setName] = useState(initialValues?.name || '');
  const [url, setUrl] = useState(initialValues?.url || '');
  const [method, setMethod] = useState(initialValues?.method || 'GET');
  const [headers, setHeaders] = useState(
    initialValues?.headers?.length ? initialValues.headers : []
  );
  const [body, setBody] = useState('');
  const [minStatus, setMinStatus] = useState(initialValues?.expectedStatus?.min ?? 200);
  const [maxStatus, setMaxStatus] = useState(initialValues?.expectedStatus?.max ?? 299);
  const [assertContains, setAssertContains] = useState(initialValues?.assertContains || '');
  const [timeoutMs, setTimeoutMs] = useState(initialValues?.timeoutMs ?? 10000);
  const [intervalSec, setIntervalSec] = useState(initialValues?.intervalSec ?? 60);
  const [failureThreshold, setFailureThreshold] = useState(
    initialValues?.failureThreshold ?? 3
  );
  const [recoveryThreshold, setRecoveryThreshold] = useState(
    initialValues?.recoveryThreshold ?? 2
  );
  const [isPublic, setIsPublic] = useState(initialValues?.isPublic ?? true);
  const [formError, setFormError] = useState('');

  function addHeaderRow() {
    if (headers.length >= 10) return;
    setHeaders((prev) => [...prev, { key: '', value: '' }]);
  }

  function updateHeader(idx, field, value) {
    setHeaders((prev) => prev.map((h, i) => (i === idx ? { ...h, [field]: value } : h)));
  }

  function removeHeader(idx) {
    setHeaders((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Monitor name is required.');
      return;
    }
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setFormError('URL must start with http:// or https://');
        return;
      }
    } catch {
      setFormError('Please enter a valid URL.');
      return;
    }

    const minNum = Number(minStatus);
    const maxNum = Number(maxStatus);
    if (minNum < 100 || maxNum > 599 || minNum > maxNum) {
      setFormError('Expected HTTP status range must be valid (100-599, min <= max).');
      return;
    }

    const cleanHeaders = headers
      .filter((h) => h.key.trim() !== '')
      .map((h) => ({ key: h.key.trim(), value: h.value }));

    const payload = {
      name: name.trim(),
      url: url.trim(),
      method,
      headers: cleanHeaders,
      expectedStatus: { min: minNum, max: maxNum },
      assertContains,
      timeoutMs: Number(timeoutMs),
      intervalSec: Number(intervalSec),
      failureThreshold: Number(failureThreshold),
      recoveryThreshold: Number(recoveryThreshold),
      isPublic,
    };

    if (method === 'POST') {
      if (!isEdit || body.length > 0) {
        payload.body = body;
      }
    } else {
      payload.body = '';
    }

    onSubmit(payload);
  }

  const displayError = formError || error;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {displayError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {displayError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="monitor-name" className="block text-sm font-medium text-slate-700">
            Monitor Name
          </label>
          <input
            id="monitor-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Production Auth API"
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        <div className="sm:col-span-1">
          <label htmlFor="monitor-method" className="block text-sm font-medium text-slate-700">
            HTTP Method
          </label>
          <select
            id="monitor-method"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="GET">GET</option>
            <option value="HEAD">HEAD</option>
            <option value="POST">POST</option>
          </select>
        </div>

        <div className="sm:col-span-1">
          <label htmlFor="monitor-interval" className="block text-sm font-medium text-slate-700">
            Check Interval
          </label>
          <select
            id="monitor-interval"
            value={intervalSec}
            onChange={(e) => setIntervalSec(Number(e.target.value))}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value={60}>Every 1 minute (60s)</option>
            <option value={300}>Every 5 minutes (300s)</option>
            <option value={900}>Every 15 minutes (900s)</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="monitor-url" className="block text-sm font-medium text-slate-700">
            Target URL
          </label>
          <input
            id="monitor-url"
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://api.example.com/health"
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <p className="mt-1 text-xs text-slate-500">
            Only HTTP and HTTPS endpoints are permitted. Private/metadata IPs are blocked in production.
          </p>
        </div>

        <div>
          <label htmlFor="min-status" className="block text-sm font-medium text-slate-700">
            Expected Status Min
          </label>
          <input
            id="min-status"
            type="number"
            min={100}
            max={599}
            value={minStatus}
            onChange={(e) => setMinStatus(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="max-status" className="block text-sm font-medium text-slate-700">
            Expected Status Max
          </label>
          <input
            id="max-status"
            type="number"
            min={100}
            max={599}
            value={maxStatus}
            onChange={(e) => setMaxStatus(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="monitor-timeout" className="block text-sm font-medium text-slate-700">
            Timeout (ms)
          </label>
          <input
            id="monitor-timeout"
            type="number"
            min={1000}
            max={30000}
            step={500}
            value={timeoutMs}
            onChange={(e) => setTimeoutMs(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="assert-contains" className="block text-sm font-medium text-slate-700">
            Response Assertion (Optional)
          </label>
          <input
            id="assert-contains"
            type="text"
            maxLength={200}
            value={assertContains}
            onChange={(e) => setAssertContains(e.target.value)}
            placeholder='e.g. "status":"ok"'
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="failure-threshold" className="block text-sm font-medium text-slate-700">
            Failure Threshold (Consecutive)
          </label>
          <input
            id="failure-threshold"
            type="number"
            min={1}
            max={10}
            value={failureThreshold}
            onChange={(e) => setFailureThreshold(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="recovery-threshold" className="block text-sm font-medium text-slate-700">
            Recovery Threshold (Consecutive)
          </label>
          <input
            id="recovery-threshold"
            type="number"
            min={1}
            max={10}
            value={recoveryThreshold}
            onChange={(e) => setRecoveryThreshold(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
      </div>

      {/* Custom Headers */}
      <div className="border-t border-slate-200 pt-5">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-medium text-slate-900">Custom Headers (Max 10)</h4>
            <p className="text-xs text-slate-500">
              {isEdit
                ? 'Existing values are masked (********). Leave masked to keep stored values.'
                : 'Header values are masked in API responses.'}
            </p>
          </div>
          <button
            type="button"
            disabled={headers.length >= 10}
            onClick={addHeaderRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Header
          </button>
        </div>

        {headers.length > 0 && (
          <div className="mt-3 space-y-2">
            {headers.map((h, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Header Name"
                  value={h.key}
                  onChange={(e) => updateHeader(idx, 'key', e.target.value)}
                  className="w-1/3 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
                <input
                  type="text"
                  placeholder="Header Value"
                  value={h.value}
                  onChange={(e) => updateHeader(idx, 'value', e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => removeHeader(idx)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Remove header"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* POST Body */}
      {method === 'POST' && (
        <div className="border-t border-slate-200 pt-5">
          <label htmlFor="monitor-body" className="block text-sm font-medium text-slate-700">
            POST Request Body (Max 10 KB)
          </label>
          {isEdit && initialValues?.hasBody && (
            <p className="mt-1 text-xs text-amber-700">
              A stored body already exists. Leave blank to keep it unchanged, or enter a new body to replace it.
            </p>
          )}
          <textarea
            id="monitor-body"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder='{"ping": true}'
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono"
          />
        </div>
      )}

      {/* Visibility */}
      <div className="border-t border-slate-200 pt-5 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-slate-900">Show on Public Status Page</p>
          <p className="text-xs text-slate-500">
            Displays monitor name and availability on your workspace status page without exposing its URL.
          </p>
        </div>
        <input
          type="checkbox"
          checked={isPublic}
          onChange={(e) => setIsPublic(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          aria-label="Show on Public Status Page"
        />
      </div>

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Monitor'}
        </button>
      </div>
    </form>
  );
}
