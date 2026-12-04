export const ok = (res, data = null, message = 'OK', status = 200) =>
  res.status(status).json({ success: true, message, data });
export const accepted = (res, data = null, message = 'Processing started') => ok(res, data, message, 202);
