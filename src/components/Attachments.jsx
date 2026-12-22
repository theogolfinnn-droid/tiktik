import { FileText, X } from 'lucide-react';

function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      res(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      rej(e);
    };
    img.src = url;
  });
}

function jpeg(img, max, q) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}

const readData = (file) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

export async function prepareFile(file) {
  if (file.type === 'application/pdf') {
    const url = await readData(file);
    return { name: file.name || 'PDF', mime: 'application/pdf', send: url, keep: url.length < 900000 ? url : null };
  }
  const img = await loadImage(file);
  const send = jpeg(img, 2000, 0.85);
  let keep = jpeg(img, 1400, 0.72);
  if (keep.length > 850000) keep = jpeg(img, 1000, 0.6);
  return { name: file.name || 'Screenshot', mime: 'image/jpeg', send, keep, thumb: jpeg(img, 240, 0.7) };
}

export function Attachments({ files, onRemove }) {
  const open = (f) => {
    if (!f.data) return;
    const [head, data] = f.data.split(',');
    const bin = atob(data);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: head.slice(5, head.indexOf(';')) }));
    window.open(url, '_blank');
  };
  if (!files.length) return null;
  return (
    <div className="import-files">
      {files.map((f) => (
        <div key={f.id} className="import-thumb" onClick={() => open(f)} role="button" aria-label={f.name}>
          {f.mime === 'application/pdf' ? <FileText size={28} /> : <img src={f.thumb || f.data} alt="" />}
          {onRemove && (
            <button
              type="button"
              aria-label="Remove"
              onClick={(e) => {
                e.stopPropagation();
                onRemove(f);
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
