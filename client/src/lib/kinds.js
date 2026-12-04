// Mirrors the server's file "kinds". The server always re-checks the real file contents.
export const KIND_ACCEPT = {
  pdf: ['.pdf'],
  image: ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tif', '.tiff', '.heic', '.heif', '.avif'],
  csv: ['.csv'], xlsx: ['.xlsx'], text: ['.txt'],
  office: ['.doc', '.docx', '.ppt', '.pptx', '.odt', '.ods', '.odp', '.rtf'],
};
export const acceptFor = (kinds = []) => kinds.flatMap((k) => KIND_ACCEPT[k] ?? []).join(',');

export function kindOfFile(file) {
  const ext = `.${(file.name.split('.').pop() || '').toLowerCase()}`;
  return Object.keys(KIND_ACCEPT).find((k) => KIND_ACCEPT[k].includes(ext)) ?? null;
}
