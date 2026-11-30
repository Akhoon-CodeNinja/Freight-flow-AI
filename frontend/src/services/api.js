const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function parseErrorMessage(response) {
  try {
    const data = await response.json();
    if (data && typeof data.detail === 'string') {
      return data.detail;
    }
  } catch {
    // ignore JSON parse errors
  }
  return `Request failed with status ${response.status}`;
}

export async function checkBackendHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  if (!res.ok) throw new Error('Backend unreachable');
  return res.json();
}

export async function fetchSampleDCs() {
  const res = await fetch(`${API_BASE}/api/sample-dcs`);
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return res.json();
}

export async function extractDCFromFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  let res;
  try {
    res = await fetch(`${API_BASE}/api/extract-dc`, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error(
      'Cannot reach FastAPI backend on port 8000. Ensure `uvicorn main:app --reload` is running.'
    );
  }

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }
  return res.json();
}

export async function downloadExportFile(format, payload) {
  const endpoint = format === 'excel' ? '/api/export/excel' : '/api/export/pdf';
  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Cannot reach FastAPI backend on port 8000. Ensure `uvicorn main:app --reload` is running.'
    );
  }

  if (!res.ok) {
    throw new Error(await parseErrorMessage(res));
  }

  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fallbackExt = format === 'excel' ? 'xlsx' : 'pdf';
  const filename = match ? match[1] : `FreightFlow_Invoice.${fallbackExt}`;

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  return filename;
}
