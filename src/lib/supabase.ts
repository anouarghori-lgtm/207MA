import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://gfhxafgxqtcswbkpaiyo.supabase.co';

const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
export const SUPABASE_BUCKET = '207ma-files';

export async function upload207maFile(
  path: string,
  file: File
): Promise<string> {
  const { error } = await supabase.storage
    .from(SUPABASE_BUCKET)
    .upload(path, file, { upsert: true });

  if (error) throw error;

  const { data } = supabase.storage
    .from(SUPABASE_BUCKET)
    .getPublicUrl(path);

  return data.publicUrl;
}

export default supabase;
