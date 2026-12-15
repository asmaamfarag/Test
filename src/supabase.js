/* ============================================================
   Supabase sync — each browser signs in anonymously and keeps its
   whole workspace as one JSON row in public.flowlane_state
   (row-level security: a user can only reach their own row).
   ============================================================ */
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const supabase = url && key ? createClient(url, key) : null;

let userId = null;

/** Returns the signed-in (anonymous) user's id, signing in on first visit. */
async function ensureUser(){
  if (userId) return userId;
  const { data: { session } } = await supabase.auth.getSession();
  if (session) return (userId = session.user.id);
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return (userId = data.user.id);
}

/** Loads this user's saved workspace, or null if they have none yet. */
export async function loadRemote(){
  const id = await ensureUser();
  const { data, error } = await supabase.from('flowlane_state').select('data').eq('user_id', id).maybeSingle();
  if (error) throw error;
  return data ? data.data : null;
}

/** Saves the whole workspace for this user. */
export async function saveRemote(state){
  const id = await ensureUser();
  const { error } = await supabase.from('flowlane_state').upsert({ user_id: id, data: state });
  if (error) throw error;
}
