import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config';

class SupabaseAuthService {
  private client: SupabaseClient | null = config.supabase.enabled
    ? createClient(config.supabase.url!, config.supabase.anonKey!, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

  get enabled() {
    return this.client !== null;
  }

  async signUp(input: { email: string; password: string; name: string; phone?: string }) {
    if (!this.client) return null;
    const { data, error } = await this.client.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        emailRedirectTo: `${config.clientUrl}/verify-email`,
        data: { name: input.name, phone: input.phone ?? null },
      },
    });
    if (error) throw error;
    if (data.user && data.user.identities?.length === 0) throw new Error('A user with this email already exists');
    return data.user;
  }

  async signIn(email: string, password: string) {
    if (!this.client) return null;
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.user;
  }

  async resendSignup(email: string) {
    if (!this.client) return;
    const { error } = await this.client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${config.clientUrl}/verify-email` } });
    if (error) throw error;
  }

  async getUser(accessToken: string) {
    if (!this.client) return null;
    const { data, error } = await this.client.auth.getUser(accessToken);
    if (error) throw error;
    return data.user;
  }
}

export const supabaseAuthService = new SupabaseAuthService();
