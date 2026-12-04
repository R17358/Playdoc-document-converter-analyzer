import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../lib/api.js';

const TERMINAL = ['completed', 'failed', 'cancelled'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const INITIAL = { phase: 'idle', uploadPct: 0, job: null, error: null };

export const cleanOptions = (o) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null));

/**
 * Upload -> start job -> poll until finished. Progress is honest:
 * upload shows the real percentage; processing is indeterminate because the server cannot know.
 */
export function useToolRunner(tool) {
  const [state, setState] = useState(INITIAL);
  const ctrl = useRef(null);
  const jobId = useRef(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const reset = useCallback(() => {
    ctrl.current?.abort();
    jobId.current = null;
    setState(INITIAL);
  }, []);

  const run = useCallback(async (files, options) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState({ ...INITIAL, phase: 'uploading' });
    try {
      let ids = [];
      if (files.length) {
        const fd = new FormData();
        files.forEach((f) => fd.append('files', f, f.name));
        const up = await api.post('/files/upload', fd, {
          signal: c.signal, timeout: 0,
          onUploadProgress: (e) => e.total && setState((s) => ({ ...s, uploadPct: Math.round((e.loaded / e.total) * 100) })),
        });
        ids = up.data.data.files.map((f) => f.id);
      }
      setState((s) => ({ ...s, phase: 'queued', uploadPct: 100 }));
      const started = await api.post(`/tools/${tool.category}/${tool.slug}`, { fileIds: ids, options: cleanOptions(options) }, { signal: c.signal });
      jobId.current = started.data.data.jobId;

      let delay = 500;
      for (;;) {
        const { data } = await api.get(`/jobs/${jobId.current}`, { signal: c.signal });
        const job = data.data;
        const phase = job.status === 'queued' ? 'queued' : job.status === 'active' ? 'processing'
          : job.status === 'completed' ? 'done' : 'error';
        setState((s) => ({ ...s, phase, job, error: job.status === 'failed' ? job.error?.message || 'Processing failed.' : null }));
        if (TERMINAL.includes(job.status)) return;
        await sleep(delay);
        delay = Math.min(Math.round(delay * 1.25), 2000);
      }
    } catch (e) {
      if (e?.code === 'ERR_CANCELED' || c.signal.aborted) return;
      setState((s) => ({ ...s, phase: 'error', error: errorMessage(e) }));
    }
  }, [tool.category, tool.slug]);

  /** Cancel while uploading/queued; the server only cancels jobs that have not started. */
  const cancel = useCallback(async () => {
    ctrl.current?.abort();
    if (jobId.current) await api.delete(`/jobs/${jobId.current}`).catch(() => {});
    jobId.current = null;
    setState(INITIAL);
  }, []);

  /** Delete this job's files from the server right now. */
  const deleteNow = useCallback(async () => {
    if (jobId.current) await api.delete(`/jobs/${jobId.current}`).catch(() => {});
    reset();
  }, [reset]);

  return { ...state, run, cancel, reset, deleteNow };
}
