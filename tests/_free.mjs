// Test helper: lets older rule-tests act freely (every call is "your turn, both slots ready").
// The turn rules themselves are tested in turns.test.mjs.
import { applyAction as aa } from '../js/engine.js';
export * from '../js/engine.js';
export function applyAction(st, uid, act, now) { if (st.tn) { if (st.tn.uid !== uid) st.tn.uid = uid; if (st.tn.mv) st.tn.mv = 0; if (st.tn.cr) st.tn.cr = 0; } return aa(st, uid, act, now); }
