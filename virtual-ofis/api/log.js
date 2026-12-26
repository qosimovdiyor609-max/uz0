import { json, guarded } from '../lib/http.js';
import { recentLog } from '../lib/store.js';

export default guarded(async (req, res) => json(res, 200, { log: await recentLog(40) }));
