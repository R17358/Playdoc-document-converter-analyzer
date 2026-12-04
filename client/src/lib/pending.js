// Hands files dropped on the home page over to the tool page (in memory only).
let pending = [];
export const setPendingFiles = (files) => { pending = files; };
export const takePendingFiles = () => { const f = pending; pending = []; return f; };
