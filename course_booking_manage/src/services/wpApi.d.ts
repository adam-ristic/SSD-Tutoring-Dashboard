declare module '@/services/wpApi' {
  export function getTokenFromUrl(): string | null;
  export function saveToken(token: string): void;
  export function getStoredToken(): string | null;
  export function clearToken(): void;
  export async function getUserByToken(token: string): Promise<{
    data?: {
      id: number;
      email: string;
      username: string;
      first_name: string;
      last_name: string;
      displayName: string;
    };
  }>;
}