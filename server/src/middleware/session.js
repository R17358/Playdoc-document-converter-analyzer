import crypto from 'node:crypto';
import { env } from '../config/env.js';

const SID_RE = /^[a-f0-9]{48}$/;
const COOKIE = 'pl_sid';

/** Anonymous guest session. Owns uploaded files and jobs; the id is unguessable (192 bits). */
export function session(req, res, next) {
  let sid = req.cookies?.[COOKIE];
  if (!sid || !SID_RE.test(sid)) {
    sid = crypto.randomBytes(24).toString('hex');
    res.cookie(COOKIE, sid, {
      httpOnly: true, sameSite: 'lax', secure: env.COOKIE_SECURE, maxAge: 7 * 24 * 3600 * 1000, path: '/',
    });
  }
  req.sid = sid;
  next();
}
