import Constants from 'expo-constants';

// The publishable key is meant to be public (the website ships the same one); every write the app
// can make goes through token-checked database functions.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://phxybimufcrsnxfepiuz.supabase.co';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_OKwNl5c5VD_IKZHi7rL_AQ_rciWCKSp';
export const PROOF_BUCKET = 'tms-documents';
export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';
export const BRAND = '#D9531E';
